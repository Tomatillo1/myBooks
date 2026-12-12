import { error } from '@sveltejs/kit';
import { mySagaChoices } from '$lib/server/services/saga-links';
import { sagaTomes } from '$lib/server/services/sagas';
import { sagaIdFromSlug, sagaIdSchema } from '$lib/server/validation';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ params, locals }) => {
	if (!sagaIdSchema.safeParse(params.id).success) error(404, 'Saga introuvable');
	const data = await sagaTomes(locals.user!.id, sagaIdFromSlug(params.id)).catch(() => null);
	if (!data) error(404, 'Saga introuvable');
	// Autres sagas (pour « Fusionner avec… »), chargées sans retarder la page
	const others = mySagaChoices(locals.user!.id)
		.then((all) => all.filter((s) => s.id !== data.saga.id))
		.catch(() => []);
	return { ...data, others };
};
