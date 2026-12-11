import { error } from '@sveltejs/kit';
import { body, run } from '$lib/server/http';
import { addReading } from '$lib/server/services/reading';
import { bookIdSchema, readingSchema } from '$lib/server/validation';
import type { RequestHandler } from './$types';

/** « + Nouvelle lecture » : { startedAt, finishedAt } (« AAAA-MM-JJ » ou null). */
export const POST: RequestHandler = async ({ params, request, locals }) => {
	if (!bookIdSchema.safeParse(params.id).success) error(404, 'Livre introuvable');
	const r = await body(request, readingSchema);
	return run(() => addReading(locals.user!.id, params.id, r));
};
