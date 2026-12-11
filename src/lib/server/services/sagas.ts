/**
 * Sagas : saga d'un livre, tomes d'une saga vus par l'utilisateur, progression, tomes manquants,
 * ajout de plusieurs tomes d'un coup. Les données Wikidata sont gardées en base (Saga, SagaVolume,
 * BookSaga) et partagées entre tous les utilisateurs.
 */
import type { BookSagaInfo, BookSummary, Entry, SagaProgress, SagaTome } from '$lib/books';
import { searchMore } from '$lib/server/books/catalog';
import { normalize } from '$lib/server/books/fuzzy';
import { googleEnabled } from '$lib/server/books/sources';
import { findSaga, sagaVolumes, surname } from '$lib/server/books/wikidata';
import { DomainError } from '$lib/server/errors';
import { prisma } from '$lib/server/prisma';
import { entriesFor, saveEntry } from './library';

const RECHECK_DAYS = 30;
const daysAgo = (d: number) => new Date(Date.now() - d * 86_400_000);

type BookRef = { id: string; title: string; authors: string[] };

/** Charge (ou rafraîchit) une saga et ses tomes depuis Wikidata. Renvoie false si ce n'est pas une vraie saga. */
async function ensureSaga(sagaQid: string): Promise<boolean> {
	const id = `wd_${sagaQid}`;
	const existing = await prisma.saga.findUnique({ where: { id }, select: { updatedAt: true } });
	if (existing && existing.updatedAt > daysAgo(RECHECK_DAYS)) return true;
	const { name, author, volumes } = await sagaVolumes(sagaQid);
	if (volumes.length < 2) return !!existing;
	// Un tome ajouté à la main au-delà de ceux de Wikidata (ex. tome 4) agrandit la saga
	const total = Math.max(volumes.length, await maxKeptPosition(id));
	await prisma.$transaction(async (tx) => {
		await tx.saga.upsert({
			where: { id },
			create: { id, name, author, total },
			update: { name, author, total }
		});
		for (const v of volumes) {
			await tx.sagaVolume.upsert({
				where: { sagaId_position: { sagaId: id, position: v.position } },
				create: { sagaId: id, ...v },
				update: { title: v.title, year: v.year, wikidataId: v.wikidataId }
			});
		}
		await tx.sagaVolume.deleteMany({
			where: { sagaId: id, position: { notIn: volumes.map((v) => v.position) } }
		});
	});
	return true;
}

/** Plus grand n° de tome parmi les livres de la saga encore dans au moins une bibliothèque. */
async function maxKeptPosition(sagaId: string): Promise<number> {
	const links = await prisma.bookSaga.findMany({
		where: { sagaId, position: { not: null } },
		select: { bookId: true, position: true }
	});
	if (!links.length) return 0;
	const kept = await prisma.userBook.findMany({
		where: { bookId: { in: links.map((l) => l.bookId) } },
		select: { bookId: true },
		distinct: ['bookId']
	});
	const ids = new Set(kept.map((k) => k.bookId));
	return Math.max(0, ...links.filter((l) => ids.has(l.bookId)).map((l) => l.position!));
}

/**
 * Recalcule le nombre de tomes d'une saga : tomes connus (Wikidata) ou plus grand tome ajouté à la
 * main encore dans une bibliothèque. Un tome 12 retiré (ou renuméroté) ne gonfle plus la saga.
 */
export async function refreshSagaTotal(sagaId: string | null | undefined) {
	if (!sagaId) return;
	const [volumes, maxPos] = await Promise.all([
		prisma.sagaVolume.count({ where: { sagaId } }),
		maxKeptPosition(sagaId)
	]);
	await prisma.saga.updateMany({
		where: { id: sagaId },
		data: { total: Math.max(volumes, maxPos, 1) }
	});
}

/** Numéro de tome d'après le titre, quand Wikidata ne le donne pas pour cette édition. */
async function positionByTitle(sagaId: string, title: string): Promise<number | null> {
	const vols = await prisma.sagaVolume.findMany({
		where: { sagaId },
		select: { position: true, title: true }
	});
	const t = normalize(title);
	// Le titre du tome le plus long contenu dans le titre du livre (« Dune - Tome 2 Le Messie de Dune »)
	const hits = vols
		.filter((v) => t.includes(normalize(v.title)))
		.sort((a, b) => b.title.length - a.title.length);
	return hits[0]?.position ?? null;
}

/** Tome d'une saga déjà en base dont le titre est contenu dans celui du livre (même auteur). */
async function knownVolume(book: BookRef): Promise<{ sagaId: string; position: number } | null> {
	const names = book.authors.map(surname).filter((x) => x.length > 1);
	if (!names.length) return null;
	const t = normalize(book.title);
	const vols = await prisma.sagaVolume.findMany({
		where: {
			saga: { OR: names.map((n) => ({ author: { contains: n, mode: 'insensitive' as const } })) }
		},
		select: { sagaId: true, position: true, title: true }
	});
	const hit = vols
		.filter((v) => normalize(v.title).length >= 6 && t.includes(normalize(v.title)))
		.sort((a, b) => b.title.length - a.title.length)[0];
	return hit ? { sagaId: hit.sagaId, position: hit.position } : null;
}

/**
 * Saga d'un livre du catalogue, calculée une fois puis gardée en base.
 * Les erreurs Wikidata ne sont pas enregistrées (on réessaiera plus tard).
 */
export async function resolveBookSaga(
	book: BookRef
): Promise<{ sagaId: string; position: number | null } | null> {
	const row = await prisma.bookSaga.findUnique({ where: { bookId: book.id } });
	if (row?.sagaId) return { sagaId: row.sagaId, position: row.position };
	if (row && row.checkedAt > daysAgo(RECHECK_DAYS)) return null;
	// Livre ajouté à la main : la saga (ou « pas de saga ») a été choisie par son auteur
	if (row && book.id.startsWith('m_')) return null;

	// Édition absente de Wikidata : son titre contient-il celui d'un tome déjà connu (même auteur) ?
	const known = await knownVolume(book);
	if (known) {
		await prisma.bookSaga.upsert({
			where: { bookId: book.id },
			create: { bookId: book.id, ...known },
			update: { ...known, checkedAt: new Date() }
		});
		return known;
	}

	const found = await findSaga(book.title, book.authors);
	const ok = found ? await ensureSaga(found.qid) : false;
	const sagaId = found && ok ? `wd_${found.qid}` : null;
	const position = sagaId ? ((await positionByTitle(sagaId, book.title)) ?? found!.position) : null;
	await prisma.bookSaga.upsert({
		where: { bookId: book.id },
		create: { bookId: book.id, sagaId, position },
		update: { sagaId, position, checkedAt: new Date() }
	});
	return sagaId ? { sagaId, position } : null;
}

/** Positions des tomes que l'utilisateur a, a lus, possède. */
async function userPositions(userId: string, sagaId: string) {
	const links = await prisma.bookSaga.findMany({
		where: { sagaId, position: { not: null } },
		select: { bookId: true, position: true }
	});
	const ubs = await prisma.userBook.findMany({
		where: { userId, bookId: { in: links.map((l) => l.bookId) } },
		select: { bookId: true, status: true, owned: true }
	});
	const pos = new Map(links.map((l) => [l.bookId, l.position!]));
	const have = new Set<number>();
	const read = new Set<number>();
	const owned = new Set<number>();
	for (const u of ubs) {
		const p = pos.get(u.bookId)!;
		have.add(p);
		if (u.status === 'LU') read.add(p);
		if (u.owned) owned.add(p);
	}
	return {
		have,
		read,
		owned,
		mine: ubs.map((u) => ({ bookId: u.bookId, position: pos.get(u.bookId)! }))
	};
}

/** Badge saga de la fiche livre (« Harry Potter · tome 5 sur 7 », « 3 tomes manquants »). */
export async function bookSagaInfo(userId: string, book: BookRef): Promise<BookSagaInfo | null> {
	const r = await resolveBookSaga(book);
	if (!r) return null;
	const saga = await prisma.saga.findUnique({
		where: { id: r.sagaId },
		select: { name: true, total: true }
	});
	if (!saga) return null;
	const [{ have }, volumes] = await Promise.all([
		userPositions(userId, r.sagaId),
		prisma.sagaVolume.findMany({ where: { sagaId: r.sagaId }, select: { position: true } })
	]);
	return {
		id: r.sagaId,
		name: saga.name,
		position: r.position,
		total: saga.total,
		// Tomes connus (Wikidata) pas encore chez moi ; une saga créée à la main n'en a pas
		missing: volumes.filter((v) => !have.has(v.position)).length
	};
}

/** Trouve dans le catalogue le livre d'un tome (une seule tentative, gardée en base). */
async function matchVolume(
	sagaId: string,
	v: { position: number; title: string },
	author: string | null
) {
	const google = googleEnabled();
	const sn = author ? surname(author) : '';
	const t = normalize(v.title);
	const words = t.split(' ').filter((w) => w.length > 2);
	// Titre du livre qui contient tous les mots du tome (accents, apostrophes et majuscules ignorés)
	const fits = (b: BookSummary) => {
		const bt = normalize(b.title);
		return bt.includes(t) || t.includes(bt) || words.every((w) => bt.includes(w));
	};
	// Requête exacte d'abord, puis plus souple (Google rate parfois « l'Ordre du phénix » entre guillemets)
	const queries = google
		? [`intitle:"${v.title}"${sn ? ` inauthor:${sn}` : ''}`, `${v.title}${sn ? ` ${sn}` : ''}`]
		: [`${v.title}${author ? ` ${author}` : ''}`];
	let best: BookSummary | null = null;
	search: for (const q of queries) {
		for (const lang of ['fr', 'all'] as const) {
			const page = await searchMore(google ? 'google' : 'ol', {
				q,
				type: 'all',
				lang,
				sort: 'relevance',
				start: 0,
				limit: 10
			});
			const ok = page.items.filter(fits);
			best = ok.find((b) => b.coverUrl) ?? ok[0] ?? null;
			if (best) break search;
		}
	}
	await prisma.sagaVolume.update({
		where: { sagaId_position: { sagaId, position: v.position } },
		data: { bookId: best?.id ?? null, coverUrl: best?.coverUrl ?? null, matchedAt: new Date() }
	});
	if (best) {
		await prisma.bookSaga.upsert({
			where: { bookId: best.id },
			create: { bookId: best.id, sagaId, position: v.position },
			update: { sagaId, position: v.position, checkedAt: new Date() }
		});
	}
	return best;
}

/** Tous les tomes d'une saga, avec ma place pour chacun (cherche les livres manquants au besoin). */
export async function sagaTomes(userId: string, sagaId: string) {
	const saga = await prisma.saga.findUnique({
		where: { id: sagaId },
		include: { volumes: { orderBy: { position: 'asc' } } }
	});
	if (!saga) throw new DomainError(404, 'Saga introuvable');
	const { mine } = await userPositions(userId, sagaId);
	const myByPos = new Map<number, string>();
	for (const m of mine) if (!myByPos.has(m.position)) myByPos.set(m.position, m.bookId);

	// Tomes pas chez moi et jamais cherchés dans le catalogue : on les cherche (en parallèle, 5 par 5)
	// (un tome introuvable est recherché à nouveau au bout de 7 jours)
	const toMatch = saga.volumes.filter(
		(v) => !myByPos.has(v.position) && (!v.matchedAt || (!v.bookId && v.matchedAt < daysAgo(7)))
	);
	for (let i = 0; i < toMatch.length; i += 5) {
		const found = await Promise.all(
			toMatch.slice(i, i + 5).map((v) => matchVolume(sagaId, v, saga.author).catch(() => null))
		);
		toMatch.slice(i, i + 5).forEach((v, j) => {
			v.bookId = found[j]?.id ?? null;
			v.coverUrl = found[j]?.coverUrl ?? null;
		});
	}

	// Tomes à moi absents de la liste Wikidata (saga créée à la main, tome 4 non relié…)
	const known = new Set(saga.volumes.map((v) => v.position));
	for (const [position, id] of myByPos) {
		if (known.has(position)) continue;
		saga.volumes.push({
			sagaId,
			position,
			title: '',
			year: null,
			wikidataId: '',
			bookId: id,
			coverUrl: null,
			matchedAt: null
		});
	}
	saga.volumes.sort((a, b) => a.position - b.position);
	const bookIds = saga.volumes
		.map((v) => myByPos.get(v.position) ?? v.bookId)
		.filter((x): x is string => !!x);
	const [books, entries] = await Promise.all([
		prisma.book.findMany({
			where: { id: { in: bookIds } },
			select: {
				id: true,
				title: true,
				authors: true,
				publishedDate: true,
				coverUrl: true,
				isbn13: true
			}
		}),
		entriesFor(userId, bookIds)
	]);
	const byId = new Map(books.map((b) => [b.id, b]));
	const tomes: SagaTome[] = saga.volumes.map((v) => {
		const id = myByPos.get(v.position) ?? v.bookId;
		const b = id ? byId.get(id) : undefined;
		const book: BookSummary | null = id
			? {
					id,
					title: b?.title ?? v.title,
					authors: b?.authors ?? (saga.author ? [saga.author] : []),
					year: b?.publishedDate?.match(/\d{4}/)?.[0] ?? v.year,
					coverUrl: b?.coverUrl ?? v.coverUrl,
					isbn13: b?.isbn13 ?? null
				}
			: null;
		return {
			position: v.position,
			title: v.title || b?.title || '',
			year: v.year,
			book,
			entry: id ? (entries[id] ?? null) : null
		};
	});
	return { saga: { id: saga.id, name: saga.name, author: saga.author, total: saga.total }, tomes };
}

/** Ajoute plusieurs tomes d'un coup avec les mêmes réglages. Renvoie les livres ajoutés (pour « Annuler »). */
export async function addSagaTomes(
	userId: string,
	sagaId: string,
	positions: number[],
	entry: Entry
) {
	const { tomes } = await sagaTomes(userId, sagaId);
	const added: string[] = [];
	for (const t of tomes) {
		if (!positions.includes(t.position) || !t.book || t.entry) continue;
		await saveEntry(userId, t.book.id, entry);
		await prisma.bookSaga.upsert({
			where: { bookId: t.book.id },
			create: { bookId: t.book.id, sagaId, position: t.position },
			update: { sagaId, position: t.position }
		});
		added.push(t.book.id);
	}
	return added;
}

/** Cherche la saga de quelques livres de ma bibliothèque pas encore vérifiés (appelé en arrière-plan). */
export async function resolvePending(userId: string, max = 4) {
	const pending = await prisma.$queryRaw<{ id: string; title: string; authors: string[] }[]>`
		SELECT b.id, b.title, b.authors
		FROM "UserBook" ub JOIN "Book" b ON b.id = ub."bookId"
		LEFT JOIN "BookSaga" bs ON bs."bookId" = b.id
		WHERE ub."userId" = ${userId} AND bs."bookId" IS NULL
		ORDER BY ub."addedAt" DESC
		LIMIT ${max}`;
	await Promise.all(pending.map((b) => resolveBookSaga(b).catch(() => null)));
	return pending.length;
}

/** Progression de toutes mes sagas (au moins un tome chez moi). */
export async function mySagas(userId: string): Promise<SagaProgress[]> {
	const rows = await prisma.$queryRaw<
		{
			sagaId: string;
			position: number;
			status: string | null;
			owned: boolean;
			coverUrl: string | null;
		}[]
	>`
		SELECT bs."sagaId", bs.position, ub.status::text AS status, ub.owned, b."coverUrl"
		FROM "UserBook" ub
		JOIN "BookSaga" bs ON bs."bookId" = ub."bookId"
		JOIN "Book" b ON b.id = ub."bookId"
		WHERE ub."userId" = ${userId} AND bs."sagaId" IS NOT NULL AND bs.position IS NOT NULL
		ORDER BY bs.position`;
	if (!rows.length) return [];
	const sagas = await prisma.saga.findMany({
		where: { id: { in: [...new Set(rows.map((r) => r.sagaId))] } },
		select: { id: true, name: true, author: true, total: true }
	});
	return sagas
		.map((s) => {
			const mine = rows.filter((r) => r.sagaId === s.id);
			const set = (f: (r: (typeof mine)[number]) => boolean) =>
				new Set(mine.filter(f).map((r) => r.position)).size;
			return {
				...s,
				have: set(() => true),
				read: set((r) => r.status === 'LU'),
				owned: set((r) => r.owned),
				covers: mine
					.map((r) => r.coverUrl)
					.filter((c): c is string => !!c)
					.slice(0, 4)
			};
		})
		.sort((a, b) => b.have / b.total - a.have / a.total || a.name.localeCompare(b.name, 'fr'));
}

export type MissingTome = {
	sagaId: string;
	sagaName: string;
	position: number;
	title: string;
	book: BookSummary | null;
	/** chez moi / possédé / dans ma wishlist */
	have: boolean;
	owned: boolean;
	wishlist: boolean;
};

/**
 * Tomes que je ne possède pas, de toutes mes sagas (page Sagas « Il me manque ») :
 * absents de ma bibliothèque, ou chez moi sans être possédés (wishlist, à lire emprunté…).
 * Une seule requête pour toutes les sagas. Une saga perso (sans liste Wikidata) donne « Tome N ».
 */
export async function missingTomes(userId: string, sagas: SagaProgress[]): Promise<MissingTome[]> {
	if (!sagas.length) return [];
	const ids = sagas.map((s) => s.id);
	const [volumes, rows] = await Promise.all([
		prisma.sagaVolume.findMany({
			where: { sagaId: { in: ids } },
			orderBy: [{ sagaId: 'asc' }, { position: 'asc' }]
		}),
		prisma.$queryRaw<
			{ sagaId: string; position: number; bookId: string; owned: boolean; wishlist: boolean }[]
		>`
			SELECT bs."sagaId", bs.position, bs."bookId", ub.owned, ub.wishlist
			FROM "BookSaga" bs JOIN "UserBook" ub ON ub."bookId" = bs."bookId" AND ub."userId" = ${userId}
			WHERE bs."sagaId" = ANY(${ids}) AND bs.position IS NOT NULL`
	]);
	const out: MissingTome[] = [];
	for (const s of sagas) {
		const mine = rows.filter((r) => r.sagaId === s.id);
		const at = (p: number) => mine.filter((r) => r.position === p);
		const vols = volumes.filter((v) => v.sagaId === s.id);
		const list = vols.length
			? vols.map((v) => ({
					position: v.position,
					title: v.title,
					year: v.year,
					coverUrl: v.coverUrl,
					bookId: v.bookId
				}))
			: Array.from({ length: s.total }, (_, i) => ({
					position: i + 1,
					title: `Tome ${i + 1}`,
					year: null,
					coverUrl: null,
					bookId: null as string | null
				}));
		for (const v of list) {
			const here = at(v.position);
			if (here.some((r) => r.owned)) continue;
			const id = here[0]?.bookId ?? v.bookId;
			out.push({
				sagaId: s.id,
				sagaName: s.name,
				position: v.position,
				title: v.title,
				book: id
					? {
							id,
							title: v.title,
							authors: s.author ? [s.author] : [],
							year: v.year,
							coverUrl: v.coverUrl,
							isbn13: null
						}
					: null,
				have: here.length > 0,
				owned: false,
				wishlist: here.some((r) => r.wishlist)
			});
		}
	}
	return out;
}
