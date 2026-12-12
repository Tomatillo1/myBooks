import { error, json } from '@sveltejs/kit';
import { DomainError } from '$lib/server/errors';
import { deleteSaga, editSaga, mergeSaga, resetSaga } from '$lib/server/services/saga-edit';
import { sagaEditSchema, sagaIdFromSlug, sagaIdSchema } from '$lib/server/validation';
import type { RequestHandler } from './$types';

/** Modifier une saga pour moi : nom, nombre de tomes, mes livres ; ou fusion / suppression / retour à l'automatique. */
export const POST: RequestHandler = async ({ params, request, locals }) => {
	if (!sagaIdSchema.safeParse(params.id).success) error(404, 'Saga introuvable');
	const parsed = sagaEditSchema.safeParse(await request.json().catch(() => null));
	if (!parsed.success) error(400, parsed.error.issues[0]?.message ?? 'Requête invalide');
	const userId = locals.user!.id;
	const sagaId = sagaIdFromSlug(params.id);
	const d = parsed.data;
	try {
		if (d.action === 'edit') await editSaga(userId, sagaId, d);
		else if (d.action === 'merge') return json(await mergeSaga(userId, sagaId, d.into));
		else if (d.action === 'delete') await deleteSaga(userId, sagaId);
		else await resetSaga(userId, sagaId);
		return json({ ok: true });
	} catch (e) {
		if (e instanceof DomainError) error(e.status, e.message);
		throw e;
	}
};
