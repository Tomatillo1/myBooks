/**
 * Clients des catalogues : Google Books (principal, clé GOOGLE_BOOKS_API_KEY) et Open Library
 * (gratuit, sans clé, très tolérant aux fautes : sert de secours et de source de corrections).
 */
import { env } from '$env/dynamic/private';
import type { BookDetail, BookSummary } from '$lib/books';

export type SearchType = 'all' | 'title' | 'author' | 'isbn';
export type SearchParams = {
	q: string;
	type: SearchType;
	lang: 'fr' | 'all';
	sort: 'relevance' | 'newest';
	start: number;
	limit: number;
};
export type SearchPage = { total: number; items: BookSummary[] };

export class CatalogError extends Error {}

const TIMEOUT = 8000;

/**
 * Petit cache mémoire (30 min, 300 réponses) : une instance Vercel sert plusieurs requêtes,
 * donc « Afficher 20 de plus », retour arrière ou même recherche = instantané.
 */
const CACHE_TTL = 30 * 60_000;
const CACHE_MAX = 300;
const cache = new Map<string, { at: number; data: Promise<unknown> }>();

async function fetchJson(url: string): Promise<unknown> {
	const r = await fetch(url, {
		signal: AbortSignal.timeout(TIMEOUT),
		headers: { 'User-Agent': 'myBooks (https://mybooks-tomatillo.vercel.app)' }
	});
	if (r.status === 404) return null;
	if (!r.ok) throw new CatalogError(`${new URL(url).host} : HTTP ${r.status}`);
	return r.json();
}

function getJson(url: string): Promise<unknown> {
	const hit = cache.get(url);
	if (hit && Date.now() - hit.at < CACHE_TTL) return hit.data;
	// Promesse partagée : deux demandes identiques en même temps = un seul appel
	const data = fetchJson(url);
	cache.set(url, { at: Date.now(), data });
	data.catch(() => cache.delete(url));
	if (cache.size > CACHE_MAX) cache.delete(cache.keys().next().value!);
	return data;
}

/** Livres vus dans les résultats Open Library : la fiche s'ouvre sans refaire la recherche lente. */
const seenOL = new Map<string, BookDetail>();
function rememberOL(b: BookDetail) {
	seenOL.delete(b.id);
	seenOL.set(b.id, b);
	if (seenOL.size > 2000) seenOL.delete(seenOL.keys().next().value!);
}

const yearOf = (d: string | null | undefined) => d?.match(/\d{4}/)?.[0] ?? null;

/** Texte brut à partir du HTML simple de Google (paragraphes conservés). */
export function htmlToText(html: string | null | undefined): string | null {
	if (!html) return null;
	const t = html
		.replace(/<\s*br\s*\/?>/gi, '\n')
		.replace(/<\/p>\s*<p[^>]*>/gi, '\n\n')
		.replace(/<[^>]+>/g, '')
		.replace(/&nbsp;/g, ' ')
		.replace(/&amp;/g, '&')
		.replace(/&quot;/g, '"')
		.replace(/&#39;|&apos;/g, "'")
		.replace(/&lt;/g, '<')
		.replace(/&gt;/g, '>')
		.replace(/\n{3,}/g, '\n\n')
		.trim();
	return t || null;
}

// ---------------------------------------------------------------- Google Books
type GVolume = {
	id: string;
	volumeInfo: {
		title?: string;
		subtitle?: string;
		authors?: string[];
		publisher?: string;
		publishedDate?: string;
		description?: string;
		pageCount?: number;
		categories?: string[];
		language?: string;
		imageLinks?: { thumbnail?: string; smallThumbnail?: string };
		industryIdentifiers?: { type: string; identifier: string }[];
	};
};

/** Couverture Google en meilleure définition (https, sans effet « page cornée »). */
export function googleCover(v: GVolume): string | null {
	const t = v.volumeInfo.imageLinks?.thumbnail ?? v.volumeInfo.imageLinks?.smallThumbnail;
	if (!t) return null;
	return t.replace(/^http:/, 'https:').replace(/&edge=curl/, '') + '&fife=w400';
}

function isbnOf(v: GVolume, type: 'ISBN_13' | 'ISBN_10') {
	return v.volumeInfo.industryIdentifiers?.find((i) => i.type === type)?.identifier ?? null;
}

function fromGoogle(v: GVolume): BookDetail {
	const i = v.volumeInfo;
	return {
		id: `g_${v.id}`,
		title: i.title ?? 'Sans titre',
		subtitle: i.subtitle ?? null,
		authors: i.authors ?? [],
		year: yearOf(i.publishedDate),
		coverUrl: googleCover(v),
		isbn13: isbnOf(v, 'ISBN_13'),
		isbn10: isbnOf(v, 'ISBN_10'),
		publisher: i.publisher ?? null,
		publishedDate: i.publishedDate ?? null,
		pageCount: i.pageCount ?? null,
		description: htmlToText(i.description),
		categories: i.categories ?? [],
		language: i.language ?? null
	};
}

export const googleEnabled = () => !!env.GOOGLE_BOOKS_API_KEY;

function googleQuery(p: SearchParams): string {
	const q = p.q.trim();
	if (p.type === 'title') return `intitle:${q}`;
	if (p.type === 'author') return `inauthor:${q}`;
	if (p.type === 'isbn') return `isbn:${q.replace(/[\s-]/g, '')}`;
	return q;
}

export async function googleSearch(p: SearchParams): Promise<SearchPage> {
	if (!googleEnabled()) throw new CatalogError('Google Books : pas de clé');
	const params = new URLSearchParams({
		q: googleQuery(p),
		startIndex: String(p.start),
		maxResults: String(p.limit),
		printType: 'books',
		orderBy: p.sort,
		key: env.GOOGLE_BOOKS_API_KEY!
	});
	if (p.lang === 'fr') params.set('langRestrict', 'fr');
	const d = (await getJson(`https://www.googleapis.com/books/v1/volumes?${params}`)) as {
		totalItems?: number;
		items?: GVolume[];
	} | null;
	const items = (d?.items ?? []).map(fromGoogle);
	return { total: d?.totalItems ?? items.length, items };
}

export async function googleGet(id: string): Promise<BookDetail | null> {
	if (!googleEnabled()) throw new CatalogError('Google Books : pas de clé');
	const d = (await getJson(
		`https://www.googleapis.com/books/v1/volumes/${encodeURIComponent(id)}?key=${env.GOOGLE_BOOKS_API_KEY}`
	)) as GVolume | null;
	return d ? fromGoogle(d) : null;
}

// ---------------------------------------------------------------- Open Library
type OLDoc = {
	key: string;
	title?: string;
	subtitle?: string;
	author_name?: string[];
	first_publish_year?: number;
	cover_i?: number;
	isbn?: string[];
	publisher?: string[];
	number_of_pages_median?: number;
	subject?: string[];
	language?: string[];
	/** Meilleure édition pour la langue demandée (paramètre lang=fr) */
	editions?: {
		docs?: {
			title?: string;
			subtitle?: string;
			cover_i?: number;
			isbn?: string[];
			publisher?: string[];
			publish_date?: string[];
			number_of_pages_median?: number;
			language?: string[];
		}[];
	};
};

// Avec lang=fr, Open Library joint l'édition française quand elle existe (titre, couverture, ISBN…)
const OL_FIELDS =
	'key,title,subtitle,author_name,first_publish_year,cover_i,isbn,publisher,number_of_pages_median,subject,language,' +
	'editions,editions.title,editions.subtitle,editions.cover_i,editions.isbn,editions.publisher,editions.publish_date,editions.language';

const olCover = (id?: number) => (id ? `https://covers.openlibrary.org/b/id/${id}-L.jpg` : null);

function fromOL(d: OLDoc): BookDetail {
	const ed = d.editions?.docs?.[0];
	const isbns = ed?.isbn?.length ? ed.isbn : (d.isbn ?? []);
	const edYear = ed?.publish_date?.[0]?.match(/\d{4}/)?.[0];
	return {
		id: `ol_${d.key.replace('/works/', '')}`,
		title: (ed?.title ?? d.title ?? 'Sans titre').normalize('NFC'),
		subtitle: (ed?.title ? ed.subtitle : d.subtitle)?.normalize('NFC') ?? null,
		authors: d.author_name ?? [],
		year: d.first_publish_year ? String(d.first_publish_year) : (edYear ?? null),
		coverUrl: olCover(ed?.cover_i ?? d.cover_i),
		isbn13: isbns.find((i) => i.length === 13) ?? null,
		isbn10: isbns.find((i) => i.length === 10) ?? null,
		publisher: ed?.publisher?.[0] ?? d.publisher?.[0] ?? null,
		publishedDate:
			ed?.publish_date?.[0] ?? (d.first_publish_year ? String(d.first_publish_year) : null),
		pageCount: d.number_of_pages_median ?? null,
		description: null,
		categories: (d.subject ?? []).slice(0, 3),
		language: (ed?.language ?? d.language)?.includes('fre')
			? 'fr'
			: ((ed?.language ?? d.language)?.[0] ?? null)
	};
}

export async function olSearch(p: SearchParams): Promise<SearchPage> {
	const params = new URLSearchParams({
		fields: OL_FIELDS,
		limit: String(p.limit),
		offset: String(p.start),
		lang: 'fr'
	});
	const q = p.q.trim();
	if (p.type === 'title') params.set('title', q);
	else if (p.type === 'author') params.set('author', q);
	else if (p.type === 'isbn') params.set('isbn', q.replace(/[\s-]/g, ''));
	else params.set('q', q);
	if (p.lang === 'fr') params.set('language', 'fre');
	if (p.sort === 'newest') params.set('sort', 'new');
	const d = (await getJson(`https://openlibrary.org/search.json?${params}`)) as {
		numFound?: number;
		docs?: OLDoc[];
	} | null;
	const items = (d?.docs ?? []).map(fromOL);
	items.forEach(rememberOL);
	return { total: d?.numFound ?? 0, items };
}

export async function olGet(workId: string): Promise<BookDetail | null> {
	const known = seenOL.get(`ol_${workId}`);
	const [s, w] = await Promise.all([
		known
			? Promise.resolve({ docs: [] })
			: (getJson(
					`https://openlibrary.org/search.json?q=key:${encodeURIComponent(`/works/${workId}`)}&fields=${OL_FIELDS}&limit=1&lang=fr`
				) as Promise<{ docs?: OLDoc[] } | null>),
		getJson(`https://openlibrary.org/works/${workId}.json`) as Promise<{
			description?: string | { value?: string };
		} | null>
	]);
	const doc = s?.docs?.[0];
	if (!known && !doc) return null;
	const book = known ? { ...known } : fromOL(doc!);
	const desc = typeof w?.description === 'string' ? w.description : w?.description?.value;
	book.description = desc?.trim() || null;
	return book;
}
