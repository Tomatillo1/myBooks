/**
 * Import Babelio : lecture du fichier CSV exporté par Babelio (côté navigateur et serveur).
 * Colonnes : ISBN ; Titre ; Auteur ; Editeur ; Date de publication ; Date d'entrée dans Babelio ;
 * Statut ; Note (sur 5, « 0.0 » = pas de note).
 */
import type { Status } from './books';
import { isIsbn13 } from './isbn';

export type BabelioRow = {
	/** N° de ligne dans le fichier (pour le résumé) */
	line: number;
	isbn: string;
	title: string;
	author: string;
	publisher: string;
	published: string;
	added: string;
	status: string;
	note: string;
};

/** Petit lecteur CSV (séparateur « ; », champs entre guillemets, "" = guillemet). */
export function parseCsvLines(text: string, sep = ';'): string[][] {
	const out: string[][] = [];
	let row: string[] = [];
	let cell = '';
	let quoted = false;
	for (let i = 0; i < text.length; i++) {
		const c = text[i];
		if (quoted) {
			if (c === '"' && text[i + 1] === '"') {
				cell += '"';
				i++;
			} else if (c === '"') quoted = false;
			else cell += c;
		} else if (c === '"') quoted = true;
		else if (c === sep) {
			row.push(cell);
			cell = '';
		} else if (c === '\n' || c === '\r') {
			if (c === '\r' && text[i + 1] === '\n') i++;
			row.push(cell);
			if (row.some((x) => x.trim())) out.push(row);
			row = [];
			cell = '';
		} else cell += c;
	}
	row.push(cell);
	if (row.some((x) => x.trim())) out.push(row);
	return out;
}

const key = (s: string) =>
	s
		.toLowerCase()
		.normalize('NFD')
		.replace(/\p{Diacritic}/gu, '')
		.replace(/[^a-z]/g, '');

/** Fichier Babelio → lignes. Lève une erreur lisible si ce n'est pas un export Babelio. */
export function parseBabelio(text: string): BabelioRow[] {
	const lines = parseCsvLines(text.replace(/^\uFEFF/, ''));
	if (!lines.length) throw new Error('Le fichier est vide.');
	const head = lines[0].map(key);
	const col = (...names: string[]) => head.findIndex((h) => names.some((n) => h.startsWith(n)));
	const idx = {
		isbn: col('isbn'),
		title: col('titre'),
		author: col('auteur'),
		publisher: col('editeur'),
		published: col('datedepublication'),
		added: col('datedentree', 'datedajout'),
		status: col('statut'),
		note: col('note')
	};
	if (idx.title < 0 || idx.author < 0 || idx.isbn < 0)
		throw new Error(
			'Ce fichier ne ressemble pas à un export Babelio (colonnes Titre, Auteur, ISBN).'
		);
	const get = (r: string[], i: number) => (i >= 0 ? (r[i] ?? '').trim() : '');
	return lines
		.slice(1)
		.map((r, k) => ({
			line: k + 2,
			isbn: get(r, idx.isbn),
			title: get(r, idx.title).replace(/\s+/g, ' '),
			author: get(r, idx.author).replace(/\s+/g, ' '),
			publisher: get(r, idx.publisher),
			published: get(r, idx.published),
			added: get(r, idx.added),
			status: get(r, idx.status),
			note: get(r, idx.note)
		}))
		.filter((r) => r.title);
}

/** Décode le fichier : UTF-8 si possible, sinon Windows-1252 (export Babelio). */
export function decodeCsv(buf: ArrayBuffer): string {
	try {
		return new TextDecoder('utf-8', { fatal: true }).decode(buf);
	} catch {
		return new TextDecoder('windows-1252').decode(buf);
	}
}

/** Statut Babelio → statut myBooks (+ Pense-bête = wishlist). */
export function statusOf(s: string): { status: Status | null; wishlist: boolean } {
	const k = key(s);
	if (k === 'lu') return { status: 'LU', wishlist: false };
	if (k.startsWith('encours')) return { status: 'EN_COURS', wishlist: false };
	if (k.startsWith('alire')) return { status: 'A_LIRE', wishlist: false };
	if (k.startsWith('abandon')) return { status: 'ABANDONNE', wishlist: false };
	if (k.startsWith('pensebete')) return { status: null, wishlist: true };
	return { status: null, wishlist: false };
}

/** Note Babelio (sur 5, demi-points) → note myBooks (1 à 10). 0 = pas de note. */
export function ratingOf(note: string): number | null {
	const n = Number(note.replace(',', '.'));
	if (!Number.isFinite(n) || n <= 0) return null;
	return Math.min(10, Math.max(1, Math.round(n * 2)));
}

/** ISBN-13 utilisable (les codes « SI… » et « 978B… » de Babelio / Amazon n'en sont pas). */
export const isbnOf = (s: string) => (isIsbn13(s) ? s : null);

const PARTICLES = new Set([
	'de',
	'du',
	'des',
	'le',
	'la',
	'les',
	'van',
	'von',
	'der',
	'den',
	'di',
	'da',
	'del',
	'della',
	'dos',
	'ten',
	'ter',
	'st',
	'mac',
	'o',
	'ben',
	'ibn',
	'el',
	'al'
]);

/**
 * Babelio écrit « Nom Prénom » : « McCullough Colleen » → « Colleen McCullough »,
 * « Saint-Exupéry Antoine de » → « Antoine de Saint-Exupéry », « Le Goff Jacques » → « Jacques Le Goff ».
 * Un seul mot (« Hergé ») reste tel quel.
 */
export function flipAuthor(raw: string): string {
	const { first, last } = splitAuthor(raw);
	return first ? `${first} ${last}` : last;
}

/** Nom de famille d'un auteur Babelio (pour comparer avec les catalogues). */
export const babelioSurname = (raw: string) => splitAuthor(raw).last;

function splitAuthor(raw: string): { first: string; last: string } {
	const words = raw
		.replace(/\([^)]*\)/g, ' ')
		.trim()
		.split(/\s+/)
		.filter(Boolean);
	if (words.length < 2) return { first: '', last: words.join(' ') };
	let n = 1;
	// Nom à particule en tête (« Le Goff », « Van Gogh », « De La Fontaine »)
	while (n < words.length - 1 && PARTICLES.has(words[n - 1].toLowerCase())) n++;
	// … ou au milieu (« Schwaller de Lubicz René »)
	while (n + 1 < words.length - 1 && PARTICLES.has(words[n].toLowerCase())) n += 2;
	return { first: words.slice(n).join(' '), last: words.slice(0, n).join(' ') };
}

export type SeriesInfo = { series: string; position: number; rest: string | null };

/**
 * « Fortune de France, tome 8 : L'Enfant Roi » → saga « Fortune de France », tome 8, titre « L'Enfant Roi ».
 * « Angélique, tome 1.1 : Marquise des anges » → tome 1.
 */
export function parseSeries(title: string): SeriesInfo | null {
	const m = title.match(
		/^(.+?)\s*[,-]\s*(?:tome|t\.|vol\.?|volume|livre)\s*(\d{1,3})(?:[.,]\d+)?(?!\s*\/)\b\s*(?:[:\-–]\s*(.*))?$/i
	);
	// « tome 1/2 » : un livre en deux volumes, pas une saga
	if (!m || /tome\s*\d+\s*\//i.test(title)) return null;
	const position = Number(m[2]);
	const series = m[1].trim();
	if (!series || !position || position > 300) return null;
	const rest = m[3]?.trim() || null;
	return { series, position, rest };
}

/** « 2025-07-01 22:35:45 » (heure de Paris) → Date. */
export function parisDate(s: string): Date | null {
	const m = s.match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?)?/);
	if (!m) return null;
	const [y, mo, d, h = '12', mi = '0', se = '0'] = m.slice(1);
	const utc = Date.UTC(+y, +mo - 1, +d, +h, +mi, +se);
	// Décalage de Paris à cette date (1 h l'hiver, 2 h l'été)
	const paris = new Date(new Date(utc).toLocaleString('en-US', { timeZone: 'Europe/Paris' }));
	const asUtc = new Date(new Date(utc).toLocaleString('en-US', { timeZone: 'UTC' }));
	const date = new Date(utc - (paris.getTime() - asUtc.getTime()));
	return Number.isNaN(date.getTime()) ? null : date;
}
