/**
 * Import Babelio : chaque ligne du fichier devient un livre de ma bibliothèque.
 * Livre retrouvé par ISBN (base, Google, Open Library) ou par titre + auteur ; sinon créé « à la main »
 * avec les infos de Babelio. Tous « Possédé », rangés dans le dossier « Babelio – à trier ».
 * Les livres « Lu » n'ont pas de date de lecture (ils ne comptent pas dans le défi).
 * Relancer l'import ne crée pas de doublons.
 */
import { randomBytes } from 'node:crypto';
import {
	babelioSurname,
	flipAuthor,
	isbnOf,
	parisDate,
	parseSeries,
	ratingOf,
	statusOf,
	type BabelioRow,
	type SeriesInfo
} from '$lib/babelio';
import type { BookSummary } from '$lib/books';
import { ensureBook, searchMore } from '$lib/server/books/catalog';
import { normalize } from '$lib/server/books/fuzzy';
import { googleEnabled } from '$lib/server/books/sources';
import { DomainError } from '$lib/server/errors';
import { prisma } from '$lib/server/prisma';
import { refreshSagaTotal, resolveBookSaga } from './sagas';
import { myLinksSql, myOverride } from './saga-links';
import { fromCatalog } from './scan';

export const IMPORT_FOLDER = 'Babelio – à trier';

export type ImportResult = {
	line: number;
	title: string;
	/** found = retrouvé dans un catalogue ; created = créé à la main ; existing = déjà chez moi */
	kind: 'found' | 'created' | 'existing' | 'error';
	bookId?: string;
	message?: string;
};

const createId = () =>
	[...randomBytes(24)].map((b) => '0123456789abcdefghijklmnopqrstuvwxyz'[b % 36]).join('');

/** Dossier « Babelio – à trier » (créé au premier import, réutilisé ensuite). */
export async function importFolder(userId: string): Promise<string> {
	const f = await prisma.folder.findFirst({
		where: { userId, name: IMPORT_FOLDER },
		select: { id: true }
	});
	if (f) return f.id;
	const created = await prisma.folder.create({
		data: { userId, name: IMPORT_FOLDER, icon: 'books', color: '#9A6A2E', visibility: 'PRIVATE' },
		select: { id: true }
	});
	return created.id;
}

const select = { id: true, title: true, authors: true } as const;
type Found = { id: string; title: string; authors: string[] };

/** Le livre trouvé correspond-il (même titre, même auteur) ? */
function sameBook(b: BookSummary, titles: string[], surname: string) {
	const t = normalize(b.title);
	const s = normalize(surname);
	const authorOk = !s || normalize(b.authors.join(' ')).includes(s);
	return authorOk && titles.some((x) => x.length >= 3 && (t === x || t.startsWith(x + ' ')));
}

async function bySearch(row: BabelioRow, series: SeriesInfo | null): Promise<string | null> {
	const surname = babelioSurname(row.author);
	const titles = [row.title, series?.rest, row.title.split(/\s*[:(]/)[0]]
		.filter((x): x is string => !!x)
		.map(normalize);
	const q = `${series?.rest ?? row.title.split(/\s*[:(]/)[0]} ${surname}`.slice(0, 200);
	const p = { q, type: 'all' as const, lang: 'all' as const, sort: 'relevance' as const };
	const sources = googleEnabled() ? (['google', 'ol'] as const) : (['ol'] as const);
	for (const src of sources) {
		const r = await searchMore(src, { ...p, start: 0, limit: 8 });
		const hit = r.items.find((b) => sameBook(b, titles, surname));
		if (hit && (await ensureBook(hit.id))) return hit.id;
	}
	return null;
}

/**
 * Open Library range souvent tous les tomes sous une même « œuvre » (« Les rois maudits ») :
 * pour un tome dont Babelio donne le titre, l'œuvre trouvée doit le contenir.
 */
function plausible(found: Found, series: SeriesInfo | null) {
	if (!found.id.startsWith('ol_') || !series?.rest) return true;
	const t = normalize(found.title);
	const rest = normalize(series.rest);
	return (
		rest.length < 3 ||
		t.includes(rest) ||
		(t.length > 8 && rest.includes(t) && t !== normalize(series.series))
	);
}

/** Livre du catalogue correspondant à la ligne (ou null). */
async function findBook(
	userId: string,
	row: BabelioRow,
	series: SeriesInfo | null
): Promise<Found | null> {
	const isbn = isbnOf(row.isbn);
	if (isbn) {
		const known = await prisma.book.findFirst({
			// Les fiches ajoutées à la main par d'autres ne sont pas reprises
			where: { isbn13: isbn, OR: [{ NOT: { id: { startsWith: 'm_' } } }, { createdById: userId }] },
			orderBy: { createdAt: 'asc' },
			select
		});
		if (known && plausible(known, series)) return known;
		const hit = await fromCatalog(isbn);
		if (hit && plausible({ id: hit.id, title: hit.title, authors: hit.authors }, series)) {
			if (await ensureBook(hit.id))
				return prisma.book.findUnique({ where: { id: hit.id }, select });
		}
	}
	const id = await bySearch(row, series);
	return id ? prisma.book.findUnique({ where: { id }, select }) : null;
}

/** Fiche « à la main » déjà créée par un import précédent (pas de doublon). */
async function myManualBook(userId: string, row: BabelioRow, title: string) {
	const isbn = isbnOf(row.isbn);
	return prisma.book.findFirst({
		where: {
			createdById: userId,
			OR: [
				...(isbn ? [{ isbn13: isbn }] : []),
				{ title: { equals: title, mode: 'insensitive' as const } }
			]
		},
		select
	});
}

async function createManual(userId: string, row: BabelioRow, title: string): Promise<Found> {
	const id = `m_${createId()}`;
	const year = row.published.match(/^\d{4}/)?.[0] ?? null;
	const authors = row.author ? [flipAuthor(row.author)] : ['Auteur inconnu'];
	return prisma.book.create({
		data: {
			id,
			createdById: userId,
			title: title.slice(0, 300),
			authors,
			isbn13: isbnOf(row.isbn),
			publisher: row.publisher || null,
			publishedDate: year,
			categories: [],
			language: null
		},
		select
	});
}

/** Range le livre dans une saga pour moi seul (n° de tome Babelio), sans toucher à la saga partagée. */
async function setMine(userId: string, bookId: string, sagaId: string, position: number) {
	await prisma.userBookSaga.upsert({
		where: { userId_bookId: { userId, bookId } },
		create: { userId, bookId, sagaId, position },
		update: { sagaId, position }
	});
}

/**
 * Saga d'après le titre Babelio (« Fortune de France, tome 8 »), quand Wikidata ne la connaît pas :
 * même nom et même auteur qu'une saga déjà en base (Wikidata ou à moi), sinon une saga perso.
 */
async function linkBabelioSaga(userId: string, book: Found, series: SeriesInfo, author: string) {
	const name = normalize(series.series);
	const surname = normalize(babelioSurname(author));
	const candidates = await prisma.saga.findMany({
		where: {
			name: { contains: series.series.split(/\s+/).at(-1)!, mode: 'insensitive' },
			OR: [{ ownerId: null }, { ownerId: userId }]
		},
		select: { id: true, name: true, author: true }
	});
	const same = candidates.find(
		(s) =>
			normalize(s.name) === name && (!s.author || !surname || normalize(s.author).includes(surname))
	);
	const sagaId = same?.id ?? `my_${createId()}`;
	if (!same)
		await prisma.saga.create({
			data: {
				id: sagaId,
				name: series.series.slice(0, 200),
				author: flipAuthor(author) || null,
				total: series.position,
				ownerId: userId
			}
		});
	await setMine(userId, book.id, sagaId, series.position);
}

async function linkSaga(userId: string, book: Found, series: SeriesInfo, author: string) {
	// Import relancé : ma saga pour ce livre (import précédent ou correction) est gardée
	if ((await myOverride(userId, book.id)) !== undefined) return;
	const link = await prisma.bookSaga.findUnique({ where: { bookId: book.id } });
	// Le n° de tome de Babelio (choisi par le lecteur) prime sur celui deviné d'après Wikidata
	if (link?.sagaId) {
		if (link.position !== series.position)
			await setMine(userId, book.id, link.sagaId, series.position);
		return;
	}
	if (!book.id.startsWith('m_')) {
		// D'abord Wikidata (vrai nombre de tomes) ; une panne n'empêche pas l'import
		const wd = await resolveBookSaga(book).catch(() => null);
		if (wd) {
			if (wd.position !== series.position)
				await setMine(userId, book.id, wd.sagaId, series.position);
			return;
		}
	}
	await linkBabelioSaga(userId, book, series, author);
}

/** Livre déjà dans ma bibliothèque pour cette ligne (même ISBN, ou même titre + auteur) : import relancé. */
async function inMyLibrary(userId: string, row: BabelioRow, series: SeriesInfo | null) {
	const isbn = isbnOf(row.isbn);
	if (isbn) {
		const ub = await prisma.userBook.findFirst({
			where: { userId, book: { isbn13: isbn } },
			select: { book: { select } }
		});
		if (ub) return ub.book;
	}
	const titles = [row.title, series?.rest].filter((t): t is string => !!t);
	const ubs = await prisma.userBook.findMany({
		where: {
			userId,
			book: { OR: titles.map((t) => ({ title: { equals: t, mode: 'insensitive' as const } })) }
		},
		select: { book: { select } },
		take: 5
	});
	const s = normalize(babelioSurname(row.author));
	return (
		ubs.map((u) => u.book).find((b) => !s || normalize(b.authors.join(' ')).includes(s)) ?? null
	);
}

async function importRow(userId: string, folderId: string, row: BabelioRow): Promise<ImportResult> {
	const series = parseSeries(row.title);
	let book = (await inMyLibrary(userId, row, series)) ?? (await findBook(userId, row, series));
	let kind: ImportResult['kind'] = 'found';
	if (!book) {
		// Titre Babelio complet (il garde « tome N » pour s'y retrouver)
		book =
			(await myManualBook(userId, row, row.title)) ?? (await createManual(userId, row, row.title));
		kind = 'created';
	}

	const { status, wishlist } = statusOf(row.status);
	const added = parisDate(row.added) ?? new Date();
	const before = await prisma.userBook.findUnique({
		where: { userId_bookId: { userId, bookId: book.id } },
		select: { id: true }
	});
	let userBookId: string;
	if (before) {
		// Déjà chez moi : on garde mes réglages
		userBookId = before.id;
		kind = 'existing';
	} else {
		const ub = await prisma.userBook.upsert({
			// (upsert : deux lignes du fichier peuvent viser le même livre en même temps)
			where: { userId_bookId: { userId, bookId: book.id } },
			update: {},
			create: {
				userId,
				bookId: book.id,
				status,
				owned: !wishlist,
				wishlist,
				addedAt: added,
				statusChangedAt: status ? added : null
			},
			select: { id: true }
		});
		userBookId = ub.id;
		// « En cours » : une lecture commencée (date inconnue → date d'ajout sur Babelio).
		// « Lu » : pas de lecture datée, le livre ne compte pas dans le défi.
		if (status === 'EN_COURS')
			await prisma.reading.create({ data: { userId, bookId: book.id, startedAt: added } });
	}
	await prisma.folderBook.createMany({ data: [{ folderId, userBookId }], skipDuplicates: true });

	const rating = ratingOf(row.note);
	if (rating) {
		const r = await prisma.review.findUnique({
			where: { userId_bookId: { userId, bookId: book.id } },
			select: { rating: true }
		});
		if (!r) await prisma.review.create({ data: { userId, bookId: book.id, rating } });
		else if (r.rating == null)
			await prisma.review.update({
				where: { userId_bookId: { userId, bookId: book.id } },
				data: { rating }
			});
	}

	if (series)
		await linkSaga(userId, book, series, row.author).catch((e) => console.warn('[import saga]', e));
	return { line: row.line, title: row.title, kind, bookId: book.id };
}

/** Importe un lot de lignes (quelques-unes à la fois : le navigateur affiche la progression). */
export async function importRows(userId: string, folderId: string, rows: BabelioRow[]) {
	const ok = await prisma.folder.findFirst({
		where: { id: folderId, userId },
		select: { id: true }
	});
	if (!ok) throw new DomainError(404, 'Dossier d’import introuvable');
	const out: ImportResult[] = [];
	for (const row of rows) {
		try {
			out.push(await importRow(userId, folderId, row));
		} catch (e) {
			console.error('[import]', row.line, e);
			out.push({
				line: row.line,
				title: row.title,
				kind: 'error',
				message: e instanceof DomainError ? e.message : 'Erreur inattendue'
			});
		}
	}
	return out;
}

/**
 * Fin d'import : les lots tournant en parallèle, une saga perso a pu être créée en double, ou avant
 * que Wikidata ne fasse connaître la vraie saga (« Les Rois maudits » tome 6 traité avant le tome 2).
 * On regroupe par nom + auteur, en préférant la saga Wikidata.
 */
export async function mergeImportSagas(userId: string) {
	const mine = await prisma.$queryRaw<
		{ id: string; name: string; author: string | null; ownerId: string | null }[]
	>`
		SELECT DISTINCT s.id, s.name, s.author, s."ownerId"
		FROM (${myLinksSql(userId)}) l JOIN "Saga" s ON s.id = l."sagaId"
		WHERE s.id LIKE 'my\_%'`;
	let merged = 0;
	for (const perso of mine) {
		const name = normalize(perso.name);
		const surname = perso.author ? normalize(perso.author).split(' ').at(-1)! : '';
		const candidates = await prisma.saga.findMany({
			where: {
				id: { not: perso.id },
				OR: [{ ownerId: null }, { ownerId: userId }],
				name: { contains: perso.name.split(/\s+/).at(-1)!, mode: 'insensitive' }
			},
			select: { id: true, name: true, author: true }
		});
		const same = candidates
			.filter(
				(c) =>
					normalize(c.name) === name &&
					(!c.author || !surname || normalize(c.author).includes(surname))
			)
			// Wikidata d'abord, puis l'id le plus petit (stable)
			.sort(
				(a, b) =>
					Number(b.id.startsWith('wd_')) - Number(a.id.startsWith('wd_')) ||
					a.id.localeCompare(b.id)
			);
		const target = same[0];
		if (!target || (target.id.startsWith('my_') && target.id > perso.id)) continue;
		await prisma.userBookSaga.updateMany({
			where: { userId, sagaId: perso.id },
			data: { sagaId: target.id }
		});
		if (perso.ownerId === userId) {
			await prisma.saga.delete({ where: { id: perso.id } }).catch(() => {});
		} else if (!perso.ownerId) {
			// Ancienne saga perso partagée (avant les corrections perso)
			await prisma.bookSaga.updateMany({
				where: { sagaId: perso.id },
				data: { sagaId: target.id }
			});
			const used = await prisma.userBookSaga.count({ where: { sagaId: perso.id } });
			if (!used) await prisma.saga.delete({ where: { id: perso.id } }).catch(() => {});
			await refreshSagaTotal(target.id);
		}
		merged++;
	}
	return { merged };
}
