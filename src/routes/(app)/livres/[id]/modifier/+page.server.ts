import { error } from '@sveltejs/kit';
import { manualBookForEdit, sagaChoices } from '$lib/server/services/manual';
import { bookIdSchema } from '$lib/server/validation';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ params, locals }) => {
	if (!bookIdSchema.safeParse(params.id).success) error(404, 'Livre introuvable');
	const initial = await manualBookForEdit(locals.user!.id, params.id);
	if (!initial) error(403, 'Seules les fiches que tu as ajoutées à la main sont modifiables');
	return { initial, sagas: await sagaChoices(locals.user!.id) };
};
