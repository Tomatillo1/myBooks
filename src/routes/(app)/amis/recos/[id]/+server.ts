import { error, json } from '@sveltejs/kit';
import { DomainError } from '$lib/server/errors';
import { recoAction } from '$lib/server/services/social';
import { recoActionSchema } from '$lib/server/validation';
import type { RequestHandler } from './$types';

/** Recommandation reçue : « Ajouter à ma wishlist », « Ignorer », la remettre. */
export const POST: RequestHandler = async ({ params, request, locals }) => {
	const parsed = recoActionSchema.safeParse(await request.json().catch(() => null));
	if (!parsed.success || !/^c[a-z0-9]{20,32}$/.test(params.id)) error(400, 'Requête invalide');
	try {
		return json(await recoAction(locals.user!.id, params.id, parsed.data.action));
	} catch (e) {
		if (e instanceof DomainError) error(e.status, e.message);
		throw e;
	}
};
