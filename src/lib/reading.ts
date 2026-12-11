/**
 * Lecture : types et calculs partagés client / serveur (dates, notes, défi, statistiques).
 * Aucune dépendance serveur : ces fonctions sont testées à part (reading.test.ts).
 */
import type { BookSummary, Visibility } from '$lib/books';

/** Date du calendrier « AAAA-MM-JJ ». */
export type Day = string;

export type ReadingItem = { id: string; startedAt: Day | null; finishedAt: Day | null };
export type ReviewItem = {
	/** 1 à 10 = demi-étoiles (7 = 3,5/5) */
	rating: number | null;
	text: string | null;
	visibility: Visibility;
	updatedAt: string;
};
export type QuoteItem = {
	id: string;
	text: string;
	page: number | null;
	/** Photo de la page (facultative) */
	imageId: string | null;
	imageUrl: string | null;
	createdAt: string;
};

/** Ma lecture d'un livre (fiche) : lectures (plus récente d'abord), avis, citations. */
export type BookReading = {
	readings: ReadingItem[];
	review: ReviewItem | null;
	quotes: QuoteItem[];
};

export const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Aujourd'hui à Paris (« AAAA-MM-JJ »). */
export function todayParis(now = new Date()): Day {
	return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(now);
}

/** Date valide du calendrier ? (refuse 2026-02-30) */
export function isDay(s: string): boolean {
	if (!DAY_RE.test(s)) return false;
	const d = new Date(`${s}T00:00:00Z`);
	return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

/** Nombre de jours entre deux dates, bornes comprises (lu le jour même = 1 jour). */
export function daysBetween(a: Day, b: Day): number {
	const ms = new Date(`${b}T00:00:00Z`).getTime() - new Date(`${a}T00:00:00Z`).getTime();
	return Math.round(ms / 86_400_000) + 1;
}

const MONTHS = [
	'janv.',
	'févr.',
	'mars',
	'avr.',
	'mai',
	'juin',
	'juil.',
	'août',
	'sept.',
	'oct.',
	'nov.',
	'déc.'
];
export const MONTH_INITIALS = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];
export const MONTH_NAMES = [
	'janvier',
	'février',
	'mars',
	'avril',
	'mai',
	'juin',
	'juillet',
	'août',
	'septembre',
	'octobre',
	'novembre',
	'décembre'
];

/** « 12 nov. 2026 » */
export function formatDay(d: Day): string {
	const [y, m, day] = d.split('-').map(Number);
	return `${day} ${MONTHS[m - 1]} ${y}`;
}

/** « 3 → 12 nov. 2026 », « 28 oct. → 3 nov. 2026 », « fini le 12 nov. 2026 », « depuis le 3 nov. 2026 » */
export function formatSpan(r: Pick<ReadingItem, 'startedAt' | 'finishedAt'>): string {
	const { startedAt: s, finishedAt: f } = r;
	if (s && f) {
		if (s === f) return `le ${formatDay(f)}`;
		const [ys, ms] = s.split('-');
		const [yf, mf] = f.split('-');
		const ds = Number(s.slice(8));
		if (ys === yf && ms === mf) return `${ds} → ${formatDay(f)}`;
		if (ys === yf) return `${ds} ${MONTHS[Number(ms) - 1]} → ${formatDay(f)}`;
		return `${formatDay(s)} → ${formatDay(f)}`;
	}
	if (f) return `fini le ${formatDay(f)}`;
	if (s) return `en cours depuis le ${formatDay(s)}`;
	return 'dates inconnues';
}

/** « 1re lecture », « 2e lecture » */
export const ordinal = (n: number) => (n === 1 ? '1re' : `${n}e`);

/** Note sur 10 → « 3,5 » (sur 5). */
export function formatRating(r: number): string {
	return (r / 2).toLocaleString('fr-FR', { maximumFractionDigits: 1 });
}

// ---------------------------------------------------------------------
// Défi annuel
// ---------------------------------------------------------------------
/**
 * Avance / retard par rapport à un rythme régulier sur l'année.
 * diff > 0 = en avance de diff livres ; < 0 = en retard.
 */
export function challengePace(read: number, goal: number, today: Day) {
	const year = Number(today.slice(0, 4));
	const daysInYear = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0 ? 366 : 365;
	const dayOfYear = daysBetween(`${year}-01-01`, today);
	const expected = (goal * dayOfYear) / daysInYear;
	return { expected, diff: Math.round(read - expected), done: read >= goal };
}

// ---------------------------------------------------------------------
// Genres (catégories Google « Fiction / Fantasy / General » → « Fantasy »)
// ---------------------------------------------------------------------
const GENRE_FR: Record<string, string> = {
	fiction: 'Roman',
	'juvenile fiction': 'Jeunesse',
	'young adult fiction': 'Young adult',
	'juvenile nonfiction': 'Documentaire jeunesse',
	fantasy: 'Fantasy',
	'action & adventure': 'Aventure',
	'science fiction': 'Science-fiction',
	romance: 'Romance',
	literary: 'Littérature',
	'mystery & detective': 'Policier',
	thrillers: 'Thriller',
	horror: 'Horreur',
	historical: 'Historique',
	history: 'Histoire',
	'biography & autobiography': 'Biographie',
	'comics & graphic novels': 'BD',
	'school & education': 'École',
	'social themes': 'Société',
	'family life': 'Famille',
	humor: 'Humour',
	poetry: 'Poésie',
	drama: 'Théâtre',
	philosophy: 'Philosophie',
	psychology: 'Psychologie',
	'self-help': 'Développement personnel',
	'literary criticism': 'Critique littéraire',
	'business & economics': 'Économie',
	science: 'Sciences',
	'true crime': 'Faits divers',
	classics: 'Classiques',
	dystopian: 'Dystopie',
	'coming of age': 'Récit initiatique',
	cooking: 'Cuisine',
	travel: 'Voyage',
	art: 'Art'
};

/** Genres en français proposés dans l'ajout manuel (un livre manuel garde son genre tel quel). */
export const GENRE_CHOICES = [...new Set(Object.values(GENRE_FR))].sort((a, b) =>
	a.localeCompare(b, 'fr')
);
const FR_LABELS = new Set(GENRE_CHOICES.map((g) => g.toLowerCase()));

/** Genres lisibles d'un livre (sans doublon). Ignore les mots-clés libres quand une catégorie existe. */
export function genresOf(categories: string[]): string[] {
	const out = new Set<string>();
	const structured = categories.filter(
		(c) => c.includes(' / ') || GENRE_FR[c.toLowerCase()] || FR_LABELS.has(c.toLowerCase())
	);
	for (const c of structured) {
		const parts = c
			.split(' / ')
			.map((p) => p.trim())
			.filter((p) => p && p.toLowerCase() !== 'general');
		const pick = parts.length > 1 ? parts[1] : parts[0];
		if (!pick) continue;
		out.add(GENRE_FR[pick.toLowerCase()] ?? pick);
	}
	return [...out];
}

// ---------------------------------------------------------------------
// Statistiques
// ---------------------------------------------------------------------
/** Une lecture terminée, avec ce qu'il faut du livre et de ma note. */
export type FinishedRow = {
	book: BookSummary & { pageCount: number | null; categories: string[] };
	startedAt: Day | null;
	finishedAt: Day;
	rating: number | null;
};

export type Ranked = { name: string; count: number };

export type Stats = {
	/** null = depuis toujours */
	year: number | null;
	/** Années où j'ai fini au moins un livre (plus récente d'abord) */
	years: number[];
	count: number;
	pages: number;
	/** Moyenne sur 5 (une décimale), null sans note */
	avgRating: number | null;
	longest: { book: BookSummary; pages: number } | null;
	/** Durée moyenne d'une lecture en jours (lectures avec début et fin) */
	avgDays: number | null;
	/** Barres : 12 mois pour une année, une barre par année sinon */
	bars: { label: string; title: string; count: number; books: BookSummary[] }[];
	genres: Ranked[];
	authors: Ranked[];
	/** Répartition des notes : 5 étoiles en premier (4,5 compte dans 4) */
	ratings: { stars: number; count: number }[];
};

function top(m: Map<string, number>, n: number): Ranked[] {
	return [...m.entries()]
		.sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'fr'))
		.slice(0, n)
		.map(([name, count]) => ({ name, count }));
}

/** Statistiques de lecture d'une année (ou depuis toujours si year = null). */
export function computeStats(all: FinishedRow[], year: number | null): Stats {
	const years = [...new Set(all.map((r) => Number(r.finishedAt.slice(0, 4))))].sort(
		(a, b) => b - a
	);
	const rows = year === null ? all : all.filter((r) => Number(r.finishedAt.slice(0, 4)) === year);

	let pages = 0;
	let longest: Stats['longest'] = null;
	for (const r of rows) {
		const p = r.book.pageCount ?? 0;
		pages += p;
		if (p && (!longest || p > longest.pages)) longest = { book: r.book, pages: p };
	}

	// Note : une fois par livre (une relecture ne compte pas double)
	const rated = new Map<string, number>();
	for (const r of rows) if (r.rating) rated.set(r.book.id, r.rating);
	const notes = [...rated.values()];
	const avgRating = notes.length
		? Math.round((notes.reduce((a, b) => a + b, 0) / notes.length / 2) * 10) / 10
		: null;

	const spans = rows
		.filter((r) => r.startedAt && r.startedAt <= r.finishedAt)
		.map((r) => daysBetween(r.startedAt!, r.finishedAt));
	const avgDays = spans.length ? Math.round(spans.reduce((a, b) => a + b, 0) / spans.length) : null;

	let bars: Stats['bars'];
	if (year !== null) {
		bars = MONTH_INITIALS.map((label, i) => ({
			label,
			title: `${MONTH_NAMES[i]} ${year}`,
			count: 0,
			books: [] as BookSummary[]
		}));
		for (const r of rows) {
			const b = bars[Number(r.finishedAt.slice(5, 7)) - 1];
			b.count++;
			b.books.push(r.book);
		}
	} else {
		const ys = [...years].reverse();
		bars = ys.map((y) => ({
			label: ys.length > 6 ? String(y).slice(2) : String(y),
			title: String(y),
			count: 0,
			books: []
		}));
		for (const r of rows) {
			const b = bars[ys.indexOf(Number(r.finishedAt.slice(0, 4)))];
			b.count++;
			b.books.push(r.book);
		}
	}

	// Genres et auteurs : un livre compte une fois même s'il a été relu
	const seen = new Set<string>();
	const genres = new Map<string, number>();
	const authors = new Map<string, number>();
	for (const r of rows) {
		if (seen.has(r.book.id)) continue;
		seen.add(r.book.id);
		for (const g of genresOf(r.book.categories)) genres.set(g, (genres.get(g) ?? 0) + 1);
		for (const a of r.book.authors.slice(0, 2)) authors.set(a, (authors.get(a) ?? 0) + 1);
	}

	const ratings = [5, 4, 3, 2, 1].map((stars) => ({
		stars,
		count: notes.filter((n) => Math.max(1, Math.floor(n / 2)) === stars).length
	}));

	return {
		year,
		years,
		count: rows.length,
		pages,
		avgRating,
		longest,
		avgDays,
		bars,
		genres: top(genres, 6),
		authors: top(authors, 6),
		ratings
	};
}
