/**
 * Catalogue : recherche (avec correction des fautes) et fiches livres.
 * Google Books d'abord ; Open Library en secours (pas de clé, panne, quota) et pour corriger
 * l'orthographe (« hary poter » → « harry potter »).
 */
import type { BookDetail } from '$lib/books';
import { prisma } from '$lib/server/prisma';
import { asIsbn, correctQuery, matchesQuery } from './fuzzy';
import {
	CatalogError,
	googleEnabled,
	googleGet,
	googleSearch,
	olGet,
	olSearch,
	type SearchPage,
	type SearchParams
} from './sources';

export type Source = 'google' | 'ol';
export type SearchResult = SearchPage & {
	/** Requête réellement utilisée (corrigée ou non), à réutiliser pour « Afficher 20 de plus ». */
	query: string;
	corrected: string | null;
	source: Source;
};

export const PAGE_SIZE = 20;
/** Au-delà, on invite à affiner la recherche plutôt que de charger encore. */
export const MAX_RESULTS = 100;

const textsOf = (p: SearchPage) => p.items.slice(0, 8).flatMap((b) => [b.title, ...b.authors]);

async function trySearch(source: Source, p: SearchParams): Promise<SearchPage | null> {
	try {
		return source === 'google' ? await googleSearch(p) : await olSearch(p);
	} catch (e) {
		if (e instanceof CatalogError || (e as Error).name === 'TimeoutError') {
			console.warn('[catalogue]', (e as Error).message);
			return null;
		}
		throw e;
	}
}

/** Première page de résultats, avec correction automatique si rien ne correspond. */
export async function search(input: Omit<SearchParams, 'start' | 'limit'>): Promise<SearchResult> {
	const base: SearchParams = { ...input, start: 0, limit: PAGE_SIZE };
	const isbn = asIsbn(base.q);
	if (isbn) base.type = 'isbn';
	const primary: Source = googleEnabled() ? 'google' : 'ol';

	const first = await trySearch(primary, base);
	if (first && first.items.length && (isbn || matchesQuery(base.q, textsOf(first)))) {
		return { ...first, query: base.q, corrected: null, source: primary };
	}
	if (isbn) {
		const other = primary === 'google' ? await trySearch('ol', base) : null;
		if (other?.items.length) return { ...other, query: base.q, corrected: null, source: 'ol' };
		return { total: 0, items: [], query: base.q, corrected: null, source: primary };
	}

	// Rien de pertinent mot pour mot. Google tolère déjà les fautes (« hary poter » → Harry Potter) :
	// ses propres résultats suffisent pour afficher « Corrigé en … », sans requête de plus.
	if (first?.items.length) {
		const fromFirst = correctQuery(base.q, textsOf(first));
		if (fromFirst && primary === 'google') {
			return { ...first, query: base.q, corrected: fromFirst, source: primary };
		}
	}
	// Sinon, Open Library (tolérant) fournit le vocabulaire pour corriger la requête.
	const ol = primary === 'ol' && first ? first : await trySearch('ol', base);
	const corrected = ol
		? correctQuery(base.q, [...textsOf(ol), ...(first ? textsOf(first) : [])])
		: null;
	if (corrected) {
		const again = await trySearch(primary, { ...base, q: corrected });
		if (again?.items.length) return { ...again, query: corrected, corrected, source: primary };
	}
	if (first?.items.length) return { ...first, query: base.q, corrected: null, source: primary };
	if (ol?.items.length) return { ...ol, query: base.q, corrected: null, source: 'ol' };
	return { total: 0, items: [], query: base.q, corrected, source: primary };
}

/** Pages suivantes : même requête, même source. */
export async function searchMore(source: Source, p: SearchParams): Promise<SearchPage> {
	return (await trySearch(source, p)) ?? { total: 0, items: [] };
}

/** Fiche complète : copie en base si le livre a déjà été ajouté par quelqu'un, sinon catalogue. */
export async function getBook(id: string): Promise<BookDetail | null> {
	const row = await prisma.book.findUnique({ where: { id } });
	if (row) {
		return {
			id: row.id,
			title: row.title,
			subtitle: row.subtitle,
			authors: row.authors,
			year: row.publishedDate?.match(/\d{4}/)?.[0] ?? null,
			coverUrl: row.coverUrl,
			isbn13: row.isbn13,
			isbn10: row.isbn10,
			publisher: row.publisher,
			publishedDate: row.publishedDate,
			pageCount: row.pageCount,
			description: row.description,
			categories: row.categories,
			language: row.language
		};
	}
	return fetchBook(id);
}

export async function fetchBook(id: string): Promise<BookDetail | null> {
	try {
		if (id.startsWith('g_')) return await googleGet(id.slice(2));
		if (id.startsWith('ol_')) return await olGet(id.slice(3));
	} catch (e) {
		if (e instanceof CatalogError || (e as Error).name === 'TimeoutError') {
			console.warn('[catalogue]', (e as Error).message);
			return null;
		}
		throw e;
	}
	return null;
}

/** Copie la fiche en base (au premier ajout) et renvoie true si le livre existe. */
export async function ensureBook(id: string): Promise<boolean> {
	if (await prisma.book.findUnique({ where: { id }, select: { id: true } })) return true;
	const b = await fetchBook(id);
	if (!b) return false;
	const data = {
		title: b.title,
		subtitle: b.subtitle,
		authors: b.authors,
		isbn13: b.isbn13,
		isbn10: b.isbn10,
		publisher: b.publisher,
		publishedDate: b.publishedDate,
		pageCount: b.pageCount,
		description: b.description,
		categories: b.categories,
		language: b.language,
		coverUrl: b.coverUrl
	};
	await prisma.book.upsert({ where: { id }, create: { id, ...data }, update: data });
	return true;
}
