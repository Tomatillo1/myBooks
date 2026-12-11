import { error } from '@sveltejs/kit';
import { body, run } from '$lib/server/http';
import { deleteReading, updateReading } from '$lib/server/services/reading';
import { cuidSchema, readingSchema } from '$lib/server/validation';
import type { RequestHandler } from './$types';

/** Modifier les dates d'une de mes lectures. */
export const PATCH: RequestHandler = async ({ params, request, locals }) => {
	if (!cuidSchema.safeParse(params.rid).success) error(404, 'Lecture introuvable');
	const r = await body(request, readingSchema);
	return run(() => updateReading(locals.user!.id, params.rid, r));
};

export const DELETE: RequestHandler = async ({ params, locals }) => {
	if (!cuidSchema.safeParse(params.rid).success) error(404, 'Lecture introuvable');
	return run(() => deleteReading(locals.user!.id, params.rid));
};
