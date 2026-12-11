import { error } from '@sveltejs/kit';
import { sagaTomes } from '$lib/server/services/sagas';
import { sagaIdFromSlug, sagaIdSchema } from '$lib/server/validation';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ params, locals }) => {
	if (!sagaIdSchema.safeParse(params.id).success) error(404, 'Saga introuvable');
	const data = await sagaTomes(locals.user!.id, sagaIdFromSlug(params.id)).catch(() => null);
	if (!data) error(404, 'Saga introuvable');
	return data;
};
