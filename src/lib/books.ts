/**
 * Livres : types et règles partagés client / serveur (aucune dépendance serveur).
 */

export const STATUSES = ['A_LIRE', 'EN_COURS', 'LU', 'ABANDONNE'] as const;
export type Status = (typeof STATUSES)[number];

export const STATUS_META: Record<
	Status,
	{ label: string; slug: string; color: string; icon: string }
> = {
	A_LIRE: { label: 'À lire', slug: 'alire', color: 'var(--st-alire)', icon: 'bookmark' },
	EN_COURS: { label: 'En cours', slug: 'encours', color: 'var(--st-encours)', icon: 'book-open' },
	LU: { label: 'Lu', slug: 'lu', color: 'var(--st-lu)', icon: 'check-circle' },
	ABANDONNE: { label: 'Abandonné', slug: 'abandonne', color: 'var(--st-aband)', icon: 'x-circle' }
};

/** Listes de la bibliothèque (onglets) : adresse « /?vue=<slug> ». */
export const VIEWS = [
	{ slug: 'tous', label: 'Tout' },
	{ slug: 'alire', label: 'À lire', status: 'A_LIRE' },
	{ slug: 'encours', label: 'En cours', status: 'EN_COURS' },
	{ slug: 'lu', label: 'Lu', status: 'LU' },
	{ slug: 'abandonne', label: 'Abandonné', status: 'ABANDONNE' },
	{ slug: 'possedes', label: 'Possédés' },
	{ slug: 'wishlist', label: 'Wishlist' }
] as const;
export type ViewSlug = (typeof VIEWS)[number]['slug'];

/** Tris des listes de ma bibliothèque. */
export const SORTS = [
	'added',
	'title',
	'author',
	'rating',
	'finished',
	'published',
	'pages'
] as const;
export type Sort = (typeof SORTS)[number];
export const SORT_LABELS: Record<Sort, string> = {
	added: 'Date d’ajout',
	title: 'Titre',
	author: 'Auteur',
	rating: 'Ma note',
	finished: 'Date de fin de lecture',
	published: 'Date de parution',
	pages: 'Nombre de pages'
};
export type ListFilters = {
	view: ViewSlug;
	q: string;
	sort: Sort;
	order: 'asc' | 'desc';
	genre: string | null;
	lang: string | null;
	/** Dossier (page d'un dossier ou filtre de la bibliothèque) */
	folder: string | null;
	/** Note minimale (1 à 5 étoiles) */
	note: number | null;
	/** Année de lecture (livres finis cette année-là) */
	annee: number | null;
};

/** Affichages des listes ; l'étagère range par auteur ou par saga. */
export type Display = 'grid' | 'list' | 'shelf';
export type ShelfBy = 'author' | 'saga';

/** Fiche courte d'un livre (résultats de recherche, listes). */
export type BookSummary = {
	id: string;
	title: string;
	authors: string[];
	year: string | null;
	coverUrl: string | null;
	isbn13: string | null;
};

/** Fiche complète (page livre). */
export type BookDetail = BookSummary & {
	subtitle: string | null;
	isbn10: string | null;
	publisher: string | null;
	publishedDate: string | null;
	pageCount: number | null;
	description: string | null;
	categories: string[];
	language: string | null;
};

/** Place d'un livre dans ma bibliothèque (folders = ids de mes dossiers). */
export type Entry = { status: Status | null; owned: boolean; wishlist: boolean; folders: string[] };

export const EMPTY_ENTRY: Entry = { status: null, owned: false, wishlist: false, folders: [] };

/** Un livre reste dans la bibliothèque tant qu'il a un statut, « Possédé », « Wishlist » ou un dossier. */
export function isKept(e: Entry): boolean {
	return e.status !== null || e.owned || e.wishlist || e.folders.length > 0;
}

// ---------------------------------------------------------------------
// Dossiers
// ---------------------------------------------------------------------
export type Visibility = 'FRIENDS' | 'PRIVATE';
export type FolderSummary = {
	id: string;
	name: string;
	icon: string;
	color: string;
	visibility: Visibility;
	/** Image perso (remplace l'icône) */
	imageId: string | null;
	imageUrl: string | null;
	count: number;
};

/** Icônes proposées pour un dossier (noms du sprite, préfixe « f-»). */
export const FOLDER_ICONS = [
	'book',
	'books',
	'heart',
	'star',
	'sparkle',
	'moon-stars',
	'sun',
	'flower',
	'tree',
	'leaf',
	'globe',
	'airplane',
	'mountains',
	'coffee',
	'ghost',
	'skull',
	'sword',
	'magic-wand',
	'rocket',
	'planet',
	'brain',
	'lightbulb',
	'palette',
	'music',
	'film',
	'graduation',
	'baby',
	'cat',
	'dog',
	'crown',
	'fire',
	'gift',
	'house',
	'briefcase',
	'game',
	'detective',
	'mask'
] as const;
export type FolderIcon = (typeof FOLDER_ICONS)[number];

/** Couleurs des tuiles de dossier (sombres, accordées à la palette Nuit). */
export const FOLDER_COLORS = [
	'#3E5C8A',
	'#2F6F73',
	'#5F7F5A',
	'#8A7A3A',
	'#9A6A2E',
	'#8A4B3A',
	'#7A3E5C',
	'#5A4B8A'
] as const;

// ---------------------------------------------------------------------
// Sagas
// ---------------------------------------------------------------------
/** Saga d'un livre (badge de la fiche). */
export type BookSagaInfo = {
	id: string;
	name: string;
	position: number | null;
	total: number;
	/** Tomes pas encore dans ma bibliothèque */
	missing: number;
};

/** Un tome d'une saga, vu par l'utilisateur connecté. */
export type SagaTome = {
	position: number;
	title: string;
	year: string | null;
	/** Livre du catalogue pour ce tome (null = introuvable) */
	book: BookSummary | null;
	/** Ma place pour ce tome (null = pas chez moi) */
	entry: Entry | null;
	/** Un autre de mes livres au même n° de tome */
	extra?: boolean;
};

/** Progression d'une saga dans ma bibliothèque. */
export type SagaProgress = {
	id: string;
	name: string;
	author: string | null;
	total: number;
	read: number;
	owned: number;
	have: number;
	covers: string[];
};

/** Lien vers une saga : /sagas/<id sans préfixe>. */
export const sagaSlug = (id: string) => id.replace(/^wd_/, '');

/** Identifiant de livre : g_<id Google>, ol_<id Open Library> ou m_<id> (ajouté à la main). */
export const BOOK_ID_RE = /^(g_[A-Za-z0-9_-]{4,40}|ol_OL\d{1,12}[WM]|m_[a-z0-9]{20,32})$/;

export const authorsLabel = (a: string[]) => (a.length ? a.join(', ') : 'Auteur inconnu');

/** Liens d'achat (recherche par ISBN, sinon par titre + auteur). */
export function shopLinks(b: Pick<BookSummary, 'isbn13' | 'title' | 'authors'>) {
	const q = encodeURIComponent(b.isbn13 ?? `${b.title} ${b.authors[0] ?? ''}`.trim());
	return [
		{ label: 'Fnac', href: `https://www.fnac.com/SearchResult/ResultList.aspx?Search=${q}` },
		{ label: 'Cultura', href: `https://www.cultura.com/search/results?search_query=${q}` },
		{ label: 'Amazon', href: `https://www.amazon.fr/s?k=${q}&i=stripbooks` }
	];
}

/** Secours si la page Babelio n'est pas trouvée : recherche Google limitée à babelio.com. */
export function babelioLink(b: Pick<BookSummary, 'title' | 'authors'>) {
	const q = encodeURIComponent(`site:babelio.com ${b.title} ${b.authors[0] ?? ''}`.trim());
	return `https://www.google.com/search?q=${q}`;
}

/** Formulaire d'ajout manuel : valeurs de départ (vide, ISBN scanné, ou fiche à modifier). */
export type ManualInitial = {
	id?: string;
	title: string;
	subtitle: string | null;
	authors: string[];
	isbn: string | null;
	publisher: string | null;
	year: number | null;
	pageCount: number | null;
	genre: string | null;
	description: string | null;
	language: 'fr' | 'en' | 'es' | 'de' | 'it' | 'other';
	coverImageId: string | null;
	coverUrl: string | null;
	saga: { id: string; name: string; position: number } | null;
};
export type SagaChoice = { id: string; name: string; author: string | null; total: number };
