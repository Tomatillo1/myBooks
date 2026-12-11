import { z } from 'zod';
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

export const folderIdSchema = z.string().regex(/^[a-z0-9]{20,32}$/);

const entryFields = {
	status: z.enum(STATUSES).nullable(),
	owned: z.boolean(),
	wishlist: z.boolean(),
	folders: z.array(folderIdSchema).max(100).default([])
};
export const entrySchema = z.object({ bookId: bookIdSchema, ...entryFields });

/** Création / modification d'un dossier. */
export const folderSchema = z.object({
	name: z.string().trim().min(1, 'Donne un nom au dossier').max(40, '40 caractères maximum'),
	icon: z.enum(FOLDER_ICONS),
	color: z.enum(FOLDER_COLORS),
	visibility: z.enum(['FRIENDS', 'PRIVATE'])
});

/** « Ajouter la saga » : tomes choisis + réglages communs. */
export const sagaAddSchema = z.object({
	positions: z.array(z.number().int().min(1).max(500)).min(1).max(100),
	...entryFields
});
export const sagaIdSchema = z.string().regex(/^Q\d{1,12}$/);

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
export const finishSchema = z.object({ finishedAt: day, ...reviewFields });

export const quoteSchema = z.object({
	text: z.string().trim().min(1, 'Écris la citation').max(2000, '2 000 caractères maximum'),
	page: z.number().int().min(1).max(20000).nullable()
});

export const challengeSchema = z.object({
	year: z.number().int().min(2000).max(2100),
	goal: z.number().int().min(1, 'Au moins 1 livre').max(1000).nullable()
});

export const cuidSchema = z.string().regex(/^[a-z0-9]{20,32}$/);
