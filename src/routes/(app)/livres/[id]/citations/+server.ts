import { error } from '@sveltejs/kit';
import { body, run } from '$lib/server/http';
import { addQuote } from '$lib/server/services/reading';
import { bookIdSchema, quoteSchema } from '$lib/server/validation';
import type { RequestHandler } from './$types';

/** Nouvelle citation : { text, page }. */
export const POST: RequestHandler = async ({ params, request, locals }) => {
	if (!bookIdSchema.safeParse(params.id).success) error(404, 'Livre introuvable');
	const q = await body(request, quoteSchema);
	return run(() => addQuote(locals.user!.id, params.id, q));
};
