import { error } from '@sveltejs/kit';
import { body, run } from '$lib/server/http';
import { updateManualBook } from '$lib/server/services/manual';
import { bookIdSchema, manualBookSchema } from '$lib/server/validation';
import type { RequestHandler } from './$types';

/** Modifier une fiche ajoutée à la main (par son auteur seulement). */
export const PUT: RequestHandler = async ({ params, request, locals }) => {
	if (!bookIdSchema.safeParse(params.id).success || !params.id.startsWith('m_'))
		error(404, 'Livre introuvable');
	const book = await body(request, manualBookSchema);
	return run(() => updateManualBook(locals.user!.id, params.id, book));
};
