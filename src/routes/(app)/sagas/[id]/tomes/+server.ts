import { error, json } from '@sveltejs/kit';
import { DomainError } from '$lib/server/errors';
import { sagaTomes } from '$lib/server/services/sagas';
import { sagaIdFromSlug, sagaIdSchema } from '$lib/server/validation';
import type { RequestHandler } from './$types';

/** Tomes d'une saga avec ma place pour chacun (feuille « Ajouter la saga »). */
export const GET: RequestHandler = async ({ params, locals }) => {
	if (!sagaIdSchema.safeParse(params.id).success) error(404, 'Saga introuvable');
	try {
		return json(await sagaTomes(locals.user!.id, sagaIdFromSlug(params.id)));
	} catch (e) {
		if (e instanceof DomainError) error(e.status, e.message);
		throw e;
	}
};
