import { error, json } from '@sveltejs/kit';
import { DomainError } from '$lib/server/errors';
import { addSagaTomes } from '$lib/server/services/sagas';
import { sagaAddSchema, sagaIdFromSlug, sagaIdSchema } from '$lib/server/validation';
import type { RequestHandler } from './$types';

/** Ajoute les tomes choisis avec les mêmes réglages ; renvoie les livres ajoutés (pour « Annuler »). */
export const POST: RequestHandler = async ({ params, request, locals }) => {
	if (!sagaIdSchema.safeParse(params.id).success) error(404, 'Saga introuvable');
	const parsed = sagaAddSchema.safeParse(await request.json().catch(() => null));
	if (!parsed.success) error(400, 'Requête invalide');
	const { positions, ...entry } = parsed.data;
	try {
		return json({
			added: await addSagaTomes(locals.user!.id, sagaIdFromSlug(params.id), positions, entry)
		});
	} catch (e) {
		if (e instanceof DomainError) error(e.status, e.message);
		throw e;
	}
};
