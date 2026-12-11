import { error } from '@sveltejs/kit';
import { body, run } from '$lib/server/http';
import { saveReview } from '$lib/server/services/reading';
import { bookIdSchema, reviewSchema } from '$lib/server/validation';
import type { RequestHandler } from './$types';

/** Ma note et mon avis : { rating (1-10 ou null), text, visibility } ; tout vide = supprimé. */
export const PUT: RequestHandler = async ({ params, request, locals }) => {
	if (!bookIdSchema.safeParse(params.id).success) error(404, 'Livre introuvable');
	const r = await body(request, reviewSchema);
	return run(() => saveReview(locals.user!.id, params.id, r));
};
