/**
 * Sagas : saga d'un livre, tomes d'une saga vus par l'utilisateur, progression, tomes manquants,
 * ajout de plusieurs tomes d'un coup. Les données Wikidata sont gardées en base (Saga, SagaVolume,
 * BookSaga) et partagées entre tous les utilisateurs ; mes corrections (saga-links.ts) priment pour moi.
 */
import type { BookSagaInfo, BookSummary, Entry, SagaProgress, SagaTome } from '$lib/books';
import { searchMore } from '$lib/server/books/catalog';
import { normalize } from '$lib/server/books/fuzzy';
import { googleEnabled } from '$lib/server/books/sources';
import { findSaga, sagaVolumes, surname } from '$lib/server/books/wikidata';
import { DomainError } from '$lib/server/errors';
import { prisma } from '$lib/server/prisma';
import { entriesFor, saveEntry } from './library';
import { maxPositions, myLinks, myOverride, sagaMeta } from './saga-links';
import { hasCorrections } from './saga-edit';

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

/** Positions des tomes que l'utilisateur a, a lus, possède (avec ses corrections). */
async function userPositions(userId: string, sagaId: string) {
	const links = await myLinks(userId, [sagaId]);
	const have = new Set<number>();
	const read = new Set<number>();
	const owned = new Set<number>();
	for (const l of links) {
		have.add(l.position);
		if (l.status === 'LU') read.add(l.position);
		if (l.owned) owned.add(l.position);
	}
	return { have, read, owned, mine: links };
}

/**
 * Saga d'un livre pour moi : ma correction, sinon la détection automatique.
 * `known` : seulement ce qui est déjà en base (pas de recherche Wikidata, copie hors ligne).
 */
async function mySagaOf(userId: string, book: BookRef, known = false) {
	const o = await myOverride(userId, book.id);
	if (o !== undefined) return o.sagaId ? { sagaId: o.sagaId, position: o.position } : null;
	if (known) {
		const row = await prisma.bookSaga.findUnique({ where: { bookId: book.id } });
		return row?.sagaId ? { sagaId: row.sagaId, position: row.position } : null;
	}
	return resolveBookSaga(book);
}

/** Badge saga de la fiche livre (« Harry Potter · tome 5 sur 7 », « 3 tomes manquants »). */
export async function bookSagaInfo(
	userId: string,
	book: BookRef,
	known = false
): Promise<BookSagaInfo | null> {
	const r = await mySagaOf(userId, book, known);
	if (!r) return null;
	const [{ have, mine }, volumes] = await Promise.all([
		userPositions(userId, r.sagaId),
		prisma.sagaVolume.findMany({ where: { sagaId: r.sagaId }, select: { position: true } })
	]);
	const meta = (await sagaMeta(userId, [r.sagaId], maxPositions(mine))).get(r.sagaId);
	if (!meta) return null;
	return {
		id: r.sagaId,
		name: meta.name,
		position: r.position,
		total: meta.total,
		// Tomes connus (Wikidata) pas encore chez moi ; une saga créée à la main n'en a pas
		missing: volumes.filter((v) => v.position <= meta.total && !have.has(v.position)).length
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
	const meta = (await sagaMeta(userId, [sagaId], maxPositions(mine))).get(sagaId)!;
	const myByPos = new Map<number, string>();
	for (const m of mine) if (!myByPos.has(m.position)) myByPos.set(m.position, m.bookId);
	// Tomes au-delà du nombre que j'ai choisi : masqués
	const known = saga.volumes.length > 0;
	saga.volumes = saga.volumes.filter((v) => v.position <= meta.total);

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

	// Tomes à moi absents de la liste Wikidata (saga créée à la main, tome 4 non relié…),
	// puis tomes encore inconnus jusqu'au nombre de tomes (saga perso : « Tome 3 » à trouver)
	const blank = (position: number, bookId: string | null) => ({
		sagaId,
		position,
		title: '',
		year: null,
		wikidataId: '',
		bookId,
		coverUrl: null,
		matchedAt: null
	});
	const listed = new Set(saga.volumes.map((v) => v.position));
	for (const [position, id] of myByPos) {
		if (!listed.has(position)) saga.volumes.push(blank(position, id));
		listed.add(position);
	}
	for (let n = 1; n <= meta.total; n++) if (!listed.has(n)) saga.volumes.push(blank(n, null));
	saga.volumes.sort((a, b) => a.position - b.position);
	const bookIds = [
		...new Set([
			...saga.volumes.map((v) => myByPos.get(v.position) ?? v.bookId),
			...mine.map((m) => m.bookId)
		])
	].filter((x): x is string => !!x);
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
	// Deux de mes livres au même n° (fusion, doublon d'édition) : le second est affiché aussi
	const shown = new Set(myByPos.values());
	for (const m of mine) {
		if (shown.has(m.bookId)) continue;
		shown.add(m.bookId);
		const b = byId.get(m.bookId);
		tomes.push({
			position: m.position,
			title: b?.title ?? '',
			year: b?.publishedDate?.match(/\d{4}/)?.[0] ?? null,
			book: b
				? {
						id: b.id,
						title: b.title,
						authors: b.authors,
						year: b.publishedDate?.match(/\d{4}/)?.[0] ?? null,
						coverUrl: b.coverUrl,
						isbn13: b.isbn13
					}
				: null,
			entry: entries[m.bookId] ?? null,
			extra: true
		});
	}
	tomes.sort((a, b) => a.position - b.position || Number(!!a.extra) - Number(!!b.extra));
	return {
		saga: {
			id: saga.id,
			name: meta.name,
			author: saga.author,
			total: meta.total,
			autoName: meta.autoName,
			autoTotal: meta.autoTotal,
			mine: meta.mine,
			custom: await hasCorrections(userId, sagaId),
			known
		},
		tomes,
		/** Tous mes livres de la saga (même deux au même n°), pour « Modifier la saga » */
		books: mine.map((m) => ({
			bookId: m.bookId,
			position: m.position,
			title: byId.get(m.bookId)?.title ?? '',
			coverUrl: byId.get(m.bookId)?.coverUrl ?? null
		}))
	};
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
		LEFT JOIN "UserBookSaga" o ON o."userId" = ub."userId" AND o."bookId" = b.id
		WHERE ub."userId" = ${userId} AND bs."bookId" IS NULL AND o."bookId" IS NULL
		ORDER BY ub."addedAt" DESC
		LIMIT ${max}`;
	await Promise.all(pending.map((b) => resolveBookSaga(b).catch(() => null)));
	return pending.length;
}

/** Progression de toutes mes sagas (au moins un tome chez moi). */
export async function mySagas(userId: string): Promise<SagaProgress[]> {
	const rows = await myLinks(userId);
	if (!rows.length) return [];
	const [meta, covers] = await Promise.all([
		sagaMeta(userId, [...new Set(rows.map((r) => r.sagaId))], maxPositions(rows)),
		prisma.book.findMany({
			where: { id: { in: rows.map((r) => r.bookId) } },
			select: { id: true, coverUrl: true }
		})
	]);
	const cover = new Map(covers.map((c) => [c.id, c.coverUrl]));
	return [...meta.values()]
		.map((s) => {
			const mine = rows.filter((r) => r.sagaId === s.id);
			const set = (f: (r: (typeof mine)[number]) => boolean) =>
				new Set(mine.filter(f).map((r) => r.position)).size;
			return {
				id: s.id,
				name: s.name,
				author: s.author,
				total: s.total,
				have: set(() => true),
				read: set((r) => r.status === 'LU'),
				owned: set((r) => r.owned),
				covers: mine
					.map((r) => cover.get(r.bookId))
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
		myLinks(userId, ids)
	]);
	const out: MissingTome[] = [];
	for (const s of sagas) {
		const mine = rows.filter((r) => r.sagaId === s.id);
		const at = (p: number) => mine.filter((r) => r.position === p);
		const vols = volumes.filter((v) => v.sagaId === s.id);
		// Tomes connus (Wikidata) jusqu'au nombre de tomes, complétés par « Tome N »
		const list = vols
			.filter((v) => v.position <= s.total)
			.map((v) => ({
				position: v.position,
				title: v.title,
				year: v.year,
				coverUrl: v.coverUrl,
				bookId: v.bookId as string | null
			}));
		const listed = new Set(list.map((v) => v.position));
		for (let n = 1; n <= s.total; n++)
			if (!listed.has(n))
				list.push({ position: n, title: `Tome ${n}`, year: null, coverUrl: null, bookId: null });
		list.sort((x, y) => x.position - y.position);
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
