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
import type { Prisma } from '../../../../generated/client';

export type LibraryBook = BookSummary & Entry & { addedAt: Date; statusChangedAt: Date | null };

const SELECT = {
	status: true,
	owned: true,
	wishlist: true,
	addedAt: true,
	statusChangedAt: true,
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

export async function list(userId: string, f: ListFilters) {
	const where: Prisma.UserBookWhereInput = viewWhere(userId, f.view);
	const book: Prisma.BookWhereInput = {};
	if (f.genre) book.categories = { has: f.genre };
	if (f.lang) book.language = f.lang;
	if (Object.keys(book).length) where.book = book;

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
	return { genres: top(genres, 12), langs: top(langs, 6) };
}

/** Place de plusieurs livres dans ma bibliothèque (pour afficher les pastilles de statut). */
export async function entriesFor(
	userId: string,
	bookIds: string[]
): Promise<Record<string, Entry>> {
	if (!bookIds.length) return {};
	const rows = await prisma.userBook.findMany({
		where: { userId, bookId: { in: bookIds } },
		select: { bookId: true, status: true, owned: true, wishlist: true }
	});
	return Object.fromEntries(
		rows.map((r) => [r.bookId, { status: r.status, owned: r.owned, wishlist: r.wishlist }])
	);
}

export async function entryOf(userId: string, bookId: string): Promise<Entry | null> {
	return (await entriesFor(userId, [bookId]))[bookId] ?? null;
}

/**
 * Enregistre la place d'un livre. Sans statut, ni « Possédé », ni « Wishlist », il est retiré.
 * Renvoie l'état final (null = plus dans la bibliothèque).
 */
export async function saveEntry(userId: string, bookId: string, e: Entry): Promise<Entry | null> {
	if (!isKept(e)) {
		await prisma.userBook.deleteMany({ where: { userId, bookId } });
		return null;
	}
	if (!(await ensureBook(bookId)))
		throw new DomainError(404, 'Livre introuvable dans le catalogue');
	const before = await prisma.userBook.findUnique({
		where: { userId_bookId: { userId, bookId } },
		select: { status: true }
	});
	const statusChangedAt = !before || before.status !== e.status ? new Date() : undefined;
	await prisma.userBook.upsert({
		where: { userId_bookId: { userId, bookId } },
		create: { userId, bookId, ...e, statusChangedAt: e.status ? new Date() : null },
		update: { ...e, ...(statusChangedAt ? { statusChangedAt } : {}) }
	});
	return e;
}
