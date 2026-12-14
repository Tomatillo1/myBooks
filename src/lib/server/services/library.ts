/**
 * Ma bibliothèque : compteurs, sections de l'accueil, listes filtrées et enregistrement d'un livre.
 * Toutes les requêtes sont limitées à l'utilisateur connecté (userId vient de la session).
 */
import {
	isKept,
	VIEWS,
	type BookSummary,
	type Entry,
	type ListFilters,
	type Status,
	type ViewSlug
} from '$lib/books';
import { prisma } from '$lib/server/prisma';
import { DomainError } from '$lib/server/errors';
import { ensureBook } from '$lib/server/books/catalog';
import { ownFolderIds } from './folders';
import { readingExtras, syncReadings } from './reading';
import type { Prisma } from '../../../../generated/client';
import { myLinksSql } from './saga-links';
import { onEntrySaved } from './activity';

export type LibraryBook = BookSummary &
	Entry & {
		addedAt: Date;
		statusChangedAt: Date | null;
		/** Saga du livre (affichage étagère par saga) */
		saga?: { name: string; position: number | null } | null;
		/** Ma note (1 à 10) et ma dernière fin de lecture (« AAAA-MM-JJ ») */
		rating?: number | null;
		finishedAt?: string | null;
	};

const SELECT = {
	status: true,
	owned: true,
	wishlist: true,
	addedAt: true,
	statusChangedAt: true,
	folders: { select: { folderId: true } },
	book: {
		select: {
			id: true,
			title: true,
			authors: true,
			publishedDate: true,
			coverUrl: true,
			isbn13: true
		}
	}
} satisfies Prisma.UserBookSelect;

type Row = Prisma.UserBookGetPayload<{ select: typeof SELECT }>;

function toLibraryBook(r: Row): LibraryBook {
	return {
		id: r.book.id,
		title: r.book.title,
		authors: r.book.authors,
		year: r.book.publishedDate?.match(/\d{4}/)?.[0] ?? null,
		coverUrl: r.book.coverUrl,
		isbn13: r.book.isbn13,
		status: r.status,
		owned: r.owned,
		wishlist: r.wishlist,
		folders: r.folders.map((f) => f.folderId),
		addedAt: r.addedAt,
		statusChangedAt: r.statusChangedAt
	};
}

export type Counts = Record<ViewSlug, number>;

export async function counts(userId: string): Promise<Counts> {
	const [total, owned, wishlist, byStatus] = await Promise.all([
		prisma.userBook.count({ where: { userId } }),
		prisma.userBook.count({ where: { userId, owned: true } }),
		prisma.userBook.count({ where: { userId, wishlist: true } }),
		prisma.userBook.groupBy({ by: ['status'], where: { userId }, _count: true })
	]);
	const s = (st: Status) => byStatus.find((g) => g.status === st)?._count ?? 0;
	return {
		tous: total,
		alire: s('A_LIRE'),
		encours: s('EN_COURS'),
		lu: s('LU'),
		abandonne: s('ABANDONNE'),
		possedes: owned,
		wishlist
	};
}

/** Sections de la page d'accueil de la bibliothèque. */
export async function home(userId: string) {
	const [reading, toRead, recent] = await Promise.all([
		prisma.userBook.findMany({
			where: { userId, status: 'EN_COURS' },
			orderBy: { statusChangedAt: 'desc' },
			select: SELECT,
			take: 10
		}),
		prisma.userBook.findMany({
			where: { userId, status: 'A_LIRE' },
			orderBy: { addedAt: 'desc' },
			select: SELECT,
			take: 12
		}),
		prisma.userBook.findMany({
			where: { userId },
			orderBy: { addedAt: 'desc' },
			select: SELECT,
			take: 12
		})
	]);
	return {
		reading: reading.map(toLibraryBook),
		toRead: toRead.map(toLibraryBook),
		recent: recent.map(toLibraryBook)
	};
}

function viewWhere(userId: string, view: ViewSlug): Prisma.UserBookWhereInput {
	const v = VIEWS.find((x) => x.slug === view);
	if (v && 'status' in v) return { userId, status: v.status };
	if (view === 'possedes') return { userId, owned: true };
	if (view === 'wishlist') return { userId, wishlist: true };
	return { userId };
}

/**
 * Livres de ma bibliothèque correspondant à une recherche tolérante aux fautes
 * (pg_trgm : similarité de mots, sans accents). Renvoie les ids de livres, du plus proche au moins proche.
 */
async function fuzzyIds(userId: string, q: string): Promise<string[]> {
	const rows = await prisma.$queryRaw<{ bookId: string }[]>`
		SELECT ub."bookId"
		FROM "UserBook" ub JOIN "Book" b ON b.id = ub."bookId"
		WHERE ub."userId" = ${userId}
		  AND extensions.word_similarity(
		        extensions.unaccent(lower(${q})),
		        extensions.unaccent(lower(b.title || ' ' || array_to_string(b.authors, ' ') || ' ' || coalesce(b.isbn13, '')))
		      ) >= 0.45
		ORDER BY extensions.word_similarity(
		        extensions.unaccent(lower(${q})),
		        extensions.unaccent(lower(b.title || ' ' || array_to_string(b.authors, ' ')))
		      ) DESC
		LIMIT 200`;
	return rows.map((r) => r.bookId);
}

/**
 * Livres d'une bibliothèque, filtrés et triés.
 * `friend` : bibliothèque d'un ami vue par moi (seulement ses dossiers « Amis » et ses notes visibles).
 */
export async function list(userId: string, f: ListFilters, friend?: { visibleFolders: string[] }) {
	if (friend && f.folder && !friend.visibleFolders.includes(f.folder)) f = { ...f, folder: null };
	const where: Prisma.UserBookWhereInput = viewWhere(userId, f.view);
	const book: Prisma.BookWhereInput = {};
	if (f.genre) book.categories = { has: f.genre };
	if (f.lang) book.language = f.lang;
	if (Object.keys(book).length) where.book = book;
	if (f.folder) where.folders = { some: { folderId: f.folder } };

	let ids: string[] | null = null;
	if (f.q.trim()) {
		ids = await fuzzyIds(userId, f.q.trim());
		where.bookId = { in: ids };
	}
	const dir = f.order;
	const orderBy: Prisma.UserBookOrderByWithRelationInput =
		f.sort === 'title'
			? { book: { title: dir } }
			: f.sort === 'published'
				? { book: { publishedDate: { sort: dir, nulls: 'last' } } }
				: f.sort === 'pages'
					? { book: { pageCount: { sort: dir, nulls: 'last' } } }
					: { addedAt: dir };
	const rows = await prisma.userBook.findMany({ where, orderBy, select: SELECT, take: 500 });
	let items = rows.map(toLibraryBook);
	if (f.sort === 'author') {
		const k = (b: LibraryBook) => (b.authors[0] ?? '').split(' ').at(-1)?.toLowerCase() ?? '';
		items.sort((a, b) => k(a).localeCompare(k(b), 'fr') * (dir === 'asc' ? 1 : -1));
	}
	// Recherche : on garde l'ordre de pertinence tant que l'utilisateur n'a pas choisi de tri
	if (ids && f.sort === 'added' && f.order === 'desc') {
		const rank = new Map(ids.map((id, i) => [id, i]));
		items = items.sort((a, b) => (rank.get(a.id) ?? 0) - (rank.get(b.id) ?? 0));
	}
	// Ma note et ma dernière fin de lecture : affichage, filtres « note » / « année », tris
	const extras = await readingExtras(
		userId,
		items.map((b) => b.id),
		!!friend
	);
	if (friend)
		for (const b of items) b.folders = b.folders.filter((id) => friend.visibleFolders.includes(id));
	for (const b of items) Object.assign(b, extras.get(b.id));
	if (f.note) items = items.filter((b) => (b.rating ?? 0) >= f.note! * 2);
	if (f.annee) items = items.filter((b) => b.finishedAt?.startsWith(String(f.annee)));
	if (f.sort === 'rating' || f.sort === 'finished') {
		const k = (b: LibraryBook) => (f.sort === 'rating' ? (b.rating ?? 0) : (b.finishedAt ?? ''));
		// Livres sans note / sans date toujours en bas
		items.sort((a, b) => {
			const ka = k(a);
			const kb = k(b);
			if (!ka !== !kb) return ka ? -1 : 1;
			return (ka < kb ? -1 : ka > kb ? 1 : 0) * (dir === 'asc' ? 1 : -1);
		});
	}
	// Saga de chaque livre (étagère rangée par saga)
	// (avec mes corrections : saga choisie et nom que je lui ai donné)
	const bookIds = items.map((b) => b.id);
	const sagas = bookIds.length
		? await prisma.$queryRaw<{ bookId: string; position: number | null; name: string }[]>`
			SELECT l."bookId", l.position, COALESCE(us.name, s.name) AS name
			FROM (${myLinksSql(userId)}) l
			JOIN "Saga" s ON s.id = l."sagaId"
			LEFT JOIN "UserSaga" us ON us."userId" = ${userId} AND us."sagaId" = s.id
			WHERE l."bookId" = ANY(${bookIds})`
		: [];
	const bySaga = new Map(sagas.map((x) => [x.bookId, x]));
	for (const b of items) {
		const x = bySaga.get(b.id);
		b.saga = x ? { name: x.name, position: x.position } : null;
	}
	return items;
}

/** Genres et langues présents dans ma bibliothèque (pour la feuille « Filtrer »). */
export async function facets(userId: string) {
	const rows = await prisma.book.findMany({
		where: { entries: { some: { userId } } },
		select: { categories: true, language: true }
	});
	const genres = new Map<string, number>();
	const langs = new Map<string, number>();
	for (const r of rows) {
		for (const c of r.categories) genres.set(c, (genres.get(c) ?? 0) + 1);
		if (r.language) langs.set(r.language, (langs.get(r.language) ?? 0) + 1);
	}
	const top = (m: Map<string, number>, n: number) =>
		[...m.entries()]
			.sort((a, b) => b[1] - a[1])
			.slice(0, n)
			.map(([k]) => k);
	const years = await prisma.$queryRaw<{ y: number }[]>`
		SELECT DISTINCT extract(year FROM "finishedAt")::int AS y FROM "Reading"
		WHERE "userId" = ${userId} AND "finishedAt" IS NOT NULL ORDER BY y DESC`;
	return { genres: top(genres, 12), langs: top(langs, 6), years: years.map((r) => r.y) };
}

/** Place de plusieurs livres dans ma bibliothèque (pour afficher les pastilles de statut). */
export async function entriesFor(
	userId: string,
	bookIds: string[]
): Promise<Record<string, Entry>> {
	if (!bookIds.length) return {};
	const rows = await prisma.userBook.findMany({
		where: { userId, bookId: { in: bookIds } },
		select: {
			bookId: true,
			status: true,
			owned: true,
			wishlist: true,
			folders: { select: { folderId: true } }
		}
	});
	return Object.fromEntries(
		rows.map((r) => [
			r.bookId,
			{
				status: r.status,
				owned: r.owned,
				wishlist: r.wishlist,
				folders: r.folders.map((f) => f.folderId)
			}
		])
	);
}

export async function entryOf(userId: string, bookId: string): Promise<Entry | null> {
	return (await entriesFor(userId, [bookId]))[bookId] ?? null;
}

/**
 * Enregistre la place d'un livre. Sans statut, ni « Possédé », ni « Wishlist », ni dossier, il est retiré.
 * Renvoie l'état final (null = plus dans la bibliothèque).
 */
export async function saveEntry(
	userId: string,
	bookId: string,
	input: Entry
): Promise<Entry | null> {
	const e: Entry = { ...input, folders: await ownFolderIds(userId, input.folders) };
	const before = await prisma.userBook.findUnique({
		where: { userId_bookId: { userId, bookId } },
		select: { status: true }
	});
	if (!isKept(e)) {
		await prisma.userBook.deleteMany({ where: { userId, bookId } });
		await syncReadings(userId, bookId, before?.status ?? null, null);
		if (before) await refreshManualSaga(bookId);
		await onEntrySaved(userId, bookId, before, null);
		return null;
	}
	if (!(await ensureBook(bookId)))
		throw new DomainError(404, 'Livre introuvable dans le catalogue');
	const statusChangedAt = !before || before.status !== e.status ? new Date() : undefined;
	const { folders, ...fields } = e;
	await prisma.$transaction(async (tx) => {
		const ub = await tx.userBook.upsert({
			where: { userId_bookId: { userId, bookId } },
			create: { userId, bookId, ...fields, statusChangedAt: e.status ? new Date() : null },
			update: { ...fields, ...(statusChangedAt ? { statusChangedAt } : {}) },
			select: { id: true }
		});
		await tx.folderBook.deleteMany({ where: { userBookId: ub.id, folderId: { notIn: folders } } });
		if (folders.length)
			await tx.folderBook.createMany({
				data: folders.map((folderId) => ({ folderId, userBookId: ub.id })),
				skipDuplicates: true
			});
	});
	await syncReadings(userId, bookId, before?.status ?? null, e.status);
	if (!before) await refreshManualSaga(bookId);
	await onEntrySaved(userId, bookId, before, e);
	return e;
}

/**
 * Livre ajouté à la main qui entre ou sort d'une bibliothèque : le nombre de tomes de sa saga est
 * recalculé (un tome 12 retiré ne laisse plus la saga à 12).
 */
async function refreshManualSaga(bookId: string) {
	if (!bookId.startsWith('m_')) return;
	const link = await prisma.bookSaga.findUnique({ where: { bookId }, select: { sagaId: true } });
	if (!link?.sagaId) return;
	// Import différé : sagas.ts importe déjà ce fichier
	const { refreshSagaTotal } = await import('./sagas');
	await refreshSagaTotal(link.sagaId);
}
