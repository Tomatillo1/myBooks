/**
 * Scanner : livre correspondant à un ISBN, et ajout de plusieurs livres d'un coup (mode série).
 */
import type { BookSummary, Entry } from '$lib/books';
import { isIsbn13 } from '$lib/isbn';
import { searchMore } from '$lib/server/books/catalog';
import { googleEnabled } from '$lib/server/books/sources';
import { DomainError } from '$lib/server/errors';
import { prisma } from '$lib/server/prisma';
import { entriesFor, saveEntry } from './library';

export type ScanHit = { book: BookSummary; entry: Entry | null };

/** Cache court des recherches d'ISBN (un même livre rescanné ne refait pas l'appel). */
const cache = new Map<string, { at: number; book: BookSummary | null }>();
const TTL = 30 * 60_000;

const summary = (b: {
	id: string;
	title: string;
	authors: string[];
	publishedDate: string | null;
	coverUrl: string | null;
	isbn13: string | null;
}): BookSummary => ({
	id: b.id,
	title: b.title,
	authors: b.authors,
	year: b.publishedDate?.match(/\d{4}/)?.[0] ?? null,
	coverUrl: b.coverUrl,
	isbn13: b.isbn13
});

export async function fromCatalog(isbn: string): Promise<BookSummary | null> {
	const hit = cache.get(isbn);
	if (hit && Date.now() - hit.at < TTL) return hit.book;
	const p = { q: isbn, type: 'isbn' as const, lang: 'all' as const, sort: 'relevance' as const };
	let book: BookSummary | null = null;
	if (googleEnabled()) {
		const g = await searchMore('google', { ...p, start: 0, limit: 5 });
		// Google renvoie parfois un autre livre pour un ISBN inconnu : on exige le même ISBN
		book = g.items.find((b) => b.isbn13 === isbn) ?? null;
	}
	if (!book) {
		const ol = await searchMore('ol', { ...p, start: 0, limit: 1 });
		book = ol.items[0] ?? null;
	}
	if (cache.size > 500) cache.clear();
	cache.set(isbn, { at: Date.now(), book });
	return book;
}

/** Livre d'un ISBN : d'abord ma bibliothèque, puis les livres déjà en base, puis les catalogues. */
export async function lookupIsbn(userId: string, isbn: string): Promise<ScanHit | null> {
	if (!isIsbn13(isbn)) throw new DomainError(400, 'Ce code n’est pas un ISBN de livre');
	const select = {
		id: true,
		title: true,
		authors: true,
		publishedDate: true,
		coverUrl: true,
		isbn13: true
	} as const;
	const mine = await prisma.book.findFirst({
		where: { isbn13: isbn, entries: { some: { userId } } },
		select
	});
	const known =
		mine ??
		(await prisma.book.findFirst({
			// Les fiches ajoutées à la main par d'autres ne sont pas proposées
			where: { isbn13: isbn, OR: [{ NOT: { id: { startsWith: 'm_' } } }, { createdById: userId }] },
			orderBy: { createdAt: 'asc' },
			select
		}));
	const book = known ? summary(known) : await fromCatalog(isbn);
	if (!book) return null;
	const entries = await entriesFor(userId, [book.id]);
	return { book, entry: entries[book.id] ?? null };
}

/**
 * Mode série : mêmes réglages pour tous les livres. Un livre déjà chez moi garde ses réglages
 * et reçoit seulement les ajouts (statut s'il est choisi, Possédé / Wishlist, dossiers en plus).
 * Renvoie l'état d'avant de chaque livre (pour « Annuler »).
 */
export async function addMany(userId: string, bookIds: string[], entry: Entry) {
	const before = await entriesFor(userId, bookIds);
	const done: { bookId: string; before: Entry | null }[] = [];
	const failed: string[] = [];
	for (const bookId of bookIds) {
		const b = before[bookId] ?? null;
		const next: Entry = b
			? {
					status: entry.status ?? b.status,
					owned: b.owned || entry.owned,
					wishlist: b.wishlist || entry.wishlist,
					folders: [...new Set([...b.folders, ...entry.folders])]
				}
			: entry;
		try {
			await saveEntry(userId, bookId, next);
			done.push({ bookId, before: b });
		} catch (e) {
			if (!(e instanceof DomainError)) throw e;
			failed.push(bookId);
		}
	}
	return { done, failed };
}
