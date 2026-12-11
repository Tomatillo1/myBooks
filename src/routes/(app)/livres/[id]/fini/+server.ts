import { error } from '@sveltejs/kit';
import { body, run } from '$lib/server/http';
import { finishBook } from '$lib/server/services/reading';
import { bookIdSchema, finishSchema } from '$lib/server/validation';
import type { RequestHandler } from './$types';

/** Feuille « J'ai fini » : date de fin, note, avis, visibilité. */
export const POST: RequestHandler = async ({ params, request, locals }) => {
	if (!bookIdSchema.safeParse(params.id).success) error(404, 'Livre introuvable');
	const r = await body(request, finishSchema);
	return run(() => finishBook(locals.user!.id, params.id, r));
};
