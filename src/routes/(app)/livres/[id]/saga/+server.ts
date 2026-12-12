import { error, json } from '@sveltejs/kit';
import { DomainError } from '$lib/server/errors';
import { setBookSaga } from '$lib/server/services/saga-edit';
import { mySagaChoices } from '$lib/server/services/saga-links';
import { bookIdSchema, bookSagaSchema } from '$lib/server/validation';
import type { RequestHandler } from './$types';

/** Sagas proposées pour ranger ce livre. */
export const GET: RequestHandler = async ({ params, locals }) => {
	if (!bookIdSchema.safeParse(params.id).success) error(404, 'Livre introuvable');
	return json({ choices: await mySagaChoices(locals.user!.id) });
};

/** Range ce livre dans une saga (existante ou nouvelle), ou dans aucune — pour moi seul. */
export const POST: RequestHandler = async ({ params, request, locals }) => {
	if (!bookIdSchema.safeParse(params.id).success) error(404, 'Livre introuvable');
	const parsed = bookSagaSchema.safeParse(await request.json().catch(() => null));
	if (!parsed.success) error(400, parsed.error.issues[0]?.message ?? 'Requête invalide');
	try {
		return json({ saga: await setBookSaga(locals.user!.id, params.id, parsed.data) });
	} catch (e) {
		if (e instanceof DomainError) error(e.status, e.message);
		throw e;
	}
};
