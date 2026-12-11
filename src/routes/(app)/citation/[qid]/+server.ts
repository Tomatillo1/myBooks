import { error } from '@sveltejs/kit';
import { body, run } from '$lib/server/http';
import { deleteQuote, updateQuote } from '$lib/server/services/reading';
import { cuidSchema, quoteSchema } from '$lib/server/validation';
import type { RequestHandler } from './$types';

export const PATCH: RequestHandler = async ({ params, request, locals }) => {
	if (!cuidSchema.safeParse(params.qid).success) error(404, 'Citation introuvable');
	const q = await body(request, quoteSchema);
	return run(() => updateQuote(locals.user!.id, params.qid, q));
};

export const DELETE: RequestHandler = async ({ params, locals }) => {
	if (!cuidSchema.safeParse(params.qid).success) error(404, 'Citation introuvable');
	return run(() => deleteQuote(locals.user!.id, params.qid));
};
