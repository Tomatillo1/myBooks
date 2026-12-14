import { z } from 'zod';
import { toIsbn13 } from '$lib/isbn';
import { PASSWORD_MAX, isPasswordValid } from '$lib/rules/password';
import {
	BOOK_ID_RE,
	FOLDER_COLORS,
	FOLDER_ICONS,
	SORTS,
	STATUSES,
	VIEWS,
	type ListFilters,
	type ViewSlug
} from '$lib/books';
import { isDay, todayParis } from '$lib/reading';

export const USERNAME_RE = /^[A-Za-z0-9_]{3,20}$/;

const email = z
	.string()
	.trim()
	.toLowerCase()
	.max(254)
	.pipe(z.email({ message: 'Adresse email invalide' }));

const username = z.string().trim().regex(USERNAME_RE, '3 à 20 caractères : lettres, chiffres ou _');

const newPassword = z
	.string()
	.max(PASSWORD_MAX)
	.refine(isPasswordValid, '8 caractères minimum, une majuscule et un chiffre');

export const loginSchema = z.object({
	email,
	password: z.string().min(1, 'Mot de passe requis').max(PASSWORD_MAX)
});

export const registerSchema = z
	.object({
		username,
		email,
		password: newPassword,
		confirm: z.string()
	})
	.refine((d) => d.password === d.confirm, {
		path: ['confirm'],
		message: 'Les mots de passe ne correspondent pas'
	});

export const forgotSchema = z.object({ email });

export const resetSchema = z
	.object({ password: newPassword, confirm: z.string() })
	.refine((d) => d.password === d.confirm, {
		path: ['confirm'],
		message: 'Les mots de passe ne correspondent pas'
	});

export const resetTokenSchema = z.string().regex(/^[A-Za-z0-9_-]{43}$/);

export const profileSchema = z
	.object({
		username,
		email,
		currentPassword: z.string().max(PASSWORD_MAX).optional().default(''),
		newPassword: z
			.union([z.literal(''), newPassword])
			.optional()
			.default(''),
		confirm: z.string().optional().default('')
	})
	.refine((d) => d.newPassword === d.confirm, {
		path: ['confirm'],
		message: 'Les mots de passe ne correspondent pas'
	});

export const deleteAccountSchema = z.object({
	password: z.string().min(1, 'Mot de passe requis').max(PASSWORD_MAX)
});

/** Transforme FormData en objet (les cases à cocher absentes restent undefined). */
export function formToObject(data: FormData): Record<string, string> {
	const out: Record<string, string> = {};
	for (const [k, v] of data) if (typeof v === 'string') out[k] = v;
	return out;
}

/** Premier message d'erreur par champ. */
export function fieldErrors(error: z.ZodError): Record<string, string> {
	const out: Record<string, string> = {};
	for (const issue of error.issues) {
		const key = String(issue.path[0] ?? 'form');
		out[key] ??= issue.message;
	}
	return out;
}

// ---------------------------------------------------------------------
// Livres
// ---------------------------------------------------------------------
export const bookIdSchema = z.string().regex(BOOK_ID_RE);
export const cuidSchema = z.string().regex(/^[a-z0-9]{20,32}$/);

export const folderIdSchema = z.string().regex(/^[a-z0-9]{20,32}$/);

const entryFields = {
	status: z.enum(STATUSES).nullable(),
	owned: z.boolean(),
	wishlist: z.boolean(),
	folders: z.array(folderIdSchema).max(100).default([])
};
export const entryFieldsSchema = z.object(entryFields);
export const entrySchema = z.object({ bookId: bookIdSchema, ...entryFields });

/** Mode série du scanner : mêmes réglages pour tous les livres. */
export const batchSchema = z.object({
	bookIds: z.array(bookIdSchema).min(1).max(200),
	...entryFields
});

const optText = (max: number, msg: string) =>
	z
		.string()
		.trim()
		.max(max, msg)
		.transform((v) => v || null)
		.nullable()
		.default(null);

/** Livre ajouté (ou modifié) à la main. Seuls le titre et l'auteur sont obligatoires. */
export const manualBookSchema = z.object({
	title: z.string().trim().min(1, 'Le titre est obligatoire').max(300, '300 caractères maximum'),
	subtitle: optText(300, '300 caractères maximum'),
	authors: z
		.array(z.string().trim().max(120, 'Nom d’auteur trop long'))
		.transform((a) => [...new Set(a.filter(Boolean))])
		.pipe(z.array(z.string()).min(1, 'Indique au moins un auteur').max(10, '10 auteurs maximum')),
	isbn: z
		.string()
		.trim()
		.transform((v) => v || null)
		.nullable()
		.default(null)
		.refine((v) => !v || !!toIsbn13(v), 'ISBN invalide (vérifie les chiffres)')
		.transform((v) => (v ? toIsbn13(v) : null)),
	publisher: optText(120, '120 caractères maximum'),
	year: z
		.number()
		.int()
		.min(1000, 'Année invalide')
		.max(new Date().getFullYear() + 2, 'Année invalide')
		.nullable()
		.default(null),
	pageCount: z
		.number()
		.int()
		.min(1, 'Nombre de pages invalide')
		.max(20000)
		.nullable()
		.default(null),
	genre: optText(60, '60 caractères maximum'),
	description: optText(5000, '5 000 caractères maximum'),
	language: z.enum(['fr', 'en', 'es', 'de', 'it', 'other']).default('fr'),
	coverImageId: cuidSchema.nullable().default(null),
	/** Saga existante (id en base) ou nouvelle saga (nom), avec le numéro du tome */
	saga: z
		.object({
			id: z
				.string()
				.regex(/^(wd_Q\d{1,12}|my_[a-z0-9]{20,32})$/)
				.nullable(),
			name: z.string().trim().max(120).nullable(),
			position: z
				.number()
				.int()
				.min(1, 'Numéro de tome invalide')
				.max(200, 'Numéro de tome invalide')
		})
		.refine((x) => x.id || x.name, 'Choisis ou nomme la saga')
		.nullable()
		.default(null)
});
export type ManualBookInput = z.infer<typeof manualBookSchema>;

/** Création / modification d'un dossier. */
export const folderSchema = z.object({
	name: z.string().trim().min(1, 'Donne un nom au dossier').max(40, '40 caractères maximum'),
	icon: z.enum(FOLDER_ICONS),
	color: z.enum(FOLDER_COLORS),
	visibility: z.enum(['FRIENDS', 'PRIVATE']),
	/** Image perso à la place de l'icône (photo déjà envoyée) ; absent = inchangée */
	imageId: cuidSchema.nullable().optional()
});

/** « Ajouter la saga » : tomes choisis + réglages communs. */
export const sagaAddSchema = z.object({
	positions: z.array(z.number().int().min(1).max(500)).min(1).max(100),
	...entryFields
});
/** N'autorise qu'une redirection interne (pas d'open redirect). */
export function safeNext(next: string | null): string {
	return next && next.startsWith('/') && !next.startsWith('//') && !next.startsWith('/\\')
		? next
		: '/';
}

/** Recommander un livre à des amis. */
export const recommendSchema = z.object({
	usernames: z.array(z.string().regex(USERNAME_RE)).min(1, 'Choisis au moins un ami').max(50),
	message: z.string().max(300, '300 caractères maximum').nullable().optional()
});
export const recoActionSchema = z.object({ action: z.enum(['wishlist', 'hide', 'restore']) });

/** Amis : action sur un pseudo. */
export const friendActionSchema = z.object({
	username: z.string().regex(USERNAME_RE),
	action: z.enum(['send', 'accept', 'decline', 'cancel', 'remove'])
});

/** Réglages › interrupteurs. */
export const preferencesSchema = z.object({ sagaEdit: z.boolean() });

/** Identifiant de saga en base : wd_Q… (Wikidata) ou my_… (créée à la main). */
const sagaRefSchema = z.string().regex(/^(wd_Q\d{1,12}|my_[a-z0-9]{20,32})$/);
const tomeNumber = z
	.number()
	.int()
	.min(1, 'Numéro de tome invalide')
	.max(500, 'Numéro de tome invalide');

/** Saga d'un livre, pour moi : existante (sagaId), nouvelle (name) ou aucune (les deux à null). */
export const bookSagaSchema = z
	.object({
		sagaId: sagaRefSchema.nullable(),
		name: z.string().trim().max(120, '120 caractères maximum').nullable().default(null),
		total: z.number().int().min(1).max(500).nullable().default(null),
		position: tomeNumber.nullable().default(null)
	})
	.refine((x) => !(x.sagaId || x.name) || x.position, 'Indique le numéro du tome');

/** « Modifier la saga » et ses actions (fusion, suppression, retour à l'automatique). */
export const sagaEditSchema = z.discriminatedUnion('action', [
	z.object({
		action: z.literal('edit'),
		name: z.string().trim().min(1, 'Donne un nom à la saga').max(120, '120 caractères maximum'),
		total: z.number().int().min(1, 'Au moins 1 tome').max(500, '500 tomes maximum'),
		books: z.array(z.object({ bookId: bookIdSchema, position: tomeNumber.nullable() })).max(500)
	}),
	z.object({ action: z.literal('merge'), into: sagaRefSchema }),
	z.object({ action: z.literal('delete') }),
	z.object({ action: z.literal('reset') })
]);

/** Saga dans l'adresse : Q… (Wikidata) ou my_… (saga créée à la main). */
export const sagaIdSchema = z.string().regex(/^(Q\d{1,12}|my_[a-z0-9]{20,32})$/);
/** Adresse → id en base (« Q8337 » → « wd_Q8337 »). */
export const sagaIdFromSlug = (slug: string) => (slug.startsWith('my_') ? slug : `wd_${slug}`);

const exploreSchema = z.object({
	q: z.string().trim().max(120).catch(''),
	type: z.enum(['all', 'title', 'author', 'isbn']).catch('all'),
	lang: z.enum(['fr', 'all']).catch('fr'),
	sort: z.enum(['relevance', 'newest']).catch('relevance')
});
export type ExploreParams = z.infer<typeof exploreSchema>;

/** Paramètres de recherche d'Explorer (valeurs invalides remplacées par les valeurs par défaut). */
export function parseExplore(params: URLSearchParams): ExploreParams {
	return exploreSchema.parse({
		q: params.get('q') ?? '',
		type: params.get('type') ?? undefined,
		lang: params.get('lang') ?? undefined,
		sort: params.get('sort') ?? undefined
	});
}

const listSchema = z.object({
	view: z.enum(VIEWS.map((v) => v.slug) as [ViewSlug, ...ViewSlug[]]).catch('tous'),
	q: z.string().trim().max(80).catch(''),
	sort: z.enum(SORTS).catch('added'),
	order: z.enum(['asc', 'desc']).catch('desc'),
	genre: z.string().trim().min(1).max(80).nullable().catch(null),
	lang: z.string().trim().min(2).max(8).nullable().catch(null),
	folder: folderIdSchema.nullable().catch(null),
	note: z.coerce.number().int().min(1).max(5).nullable().catch(null),
	annee: z.coerce.number().int().min(1900).max(2100).nullable().catch(null)
});

/** Filtres d'une liste de ma bibliothèque (« /?vue=lu&sort=title… »). */
export function parseList(params: URLSearchParams): ListFilters {
	return listSchema.parse({
		view: params.get('vue') ?? undefined,
		q: params.get('q') ?? '',
		sort: params.get('sort') ?? undefined,
		order: params.get('order') ?? undefined,
		genre: params.get('genre'),
		lang: params.get('lang'),
		folder: params.get('dossier'),
		note: params.get('note'),
		annee: params.get('annee')
	});
}

// ---------------------------------------------------------------------
// Lecture : lectures, avis, citations, défi
// ---------------------------------------------------------------------
const day = z
	.string()
	.refine(isDay, 'Date invalide')
	// Pas de date dans le futur (un jour de marge pour les fuseaux horaires)
	.refine((d) => d <= addDays(todayParis(), 1), 'Cette date est dans le futur');

function addDays(d: string, n: number): string {
	const t = new Date(`${d}T00:00:00Z`);
	t.setUTCDate(t.getUTCDate() + n);
	return t.toISOString().slice(0, 10);
}

export const readingSchema = z
	.object({ startedAt: day.nullable(), finishedAt: day.nullable() })
	.refine((r) => r.startedAt || r.finishedAt, {
		path: ['startedAt'],
		message: 'Indique au moins une date'
	})
	.refine((r) => !r.startedAt || !r.finishedAt || r.startedAt <= r.finishedAt, {
		path: ['finishedAt'],
		message: 'La fin est avant le début'
	});

const reviewFields = {
	rating: z.number().int().min(1).max(10).nullable(),
	text: z
		.string()
		.trim()
		.max(5000, '5 000 caractères maximum')
		.transform((t) => t || null)
		.nullable(),
	visibility: z.enum(['FRIENDS', 'PRIVATE'])
};
export const reviewSchema = z.object(reviewFields);

/** Feuille « J'ai fini » : date de fin + note / avis facultatifs. */
/** finishedAt null = « Je ne sais plus » : lu, sans date (hors défi). */
export const finishSchema = z.object({ finishedAt: day.nullable(), ...reviewFields });

export const quoteSchema = z
	.object({
		text: z.string().trim().max(2000, '2 000 caractères maximum'),
		page: z.number().int().min(1).max(20000).nullable(),
		imageId: cuidSchema.nullable().default(null)
	})
	.refine((q) => q.text || q.imageId, { message: 'Écris la citation ou photographie la page' });

export const challengeSchema = z.object({
	year: z.number().int().min(2000).max(2100),
	goal: z.number().int().min(1, 'Au moins 1 livre').max(1000).nullable()
});

/** Import Babelio : un lot de lignes du fichier (folderId absent au premier appel). */
const cell = (max: number) => z.string().trim().max(max).default('');
export const importSchema = z.object({
	folderId: cuidSchema.nullable().default(null),
	rows: z
		.array(
			z.object({
				line: z.number().int().min(1).max(100_000),
				isbn: cell(30),
				title: z.string().trim().min(1).max(500),
				author: cell(300),
				publisher: cell(200),
				published: cell(30),
				added: cell(30),
				status: cell(40),
				note: cell(10)
			})
		)
		.max(10)
});
