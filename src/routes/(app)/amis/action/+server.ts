import { error, json } from '@sveltejs/kit';
import { DomainError } from '$lib/server/errors';
import { friendAction } from '$lib/server/services/friends';
import { friendActionSchema } from '$lib/server/validation';
import type { RequestHandler } from './$types';

/** Demander en ami, accepter, refuser, annuler, retirer. */
export const POST: RequestHandler = async ({ request, locals }) => {
	const parsed = friendActionSchema.safeParse(await request.json().catch(() => null));
	if (!parsed.success) error(400, 'Requête invalide');
	try {
		const relation = await friendAction(locals.user!.id, parsed.data.username, parsed.data.action);
		return json({ relation });
	} catch (e) {
		if (e instanceof DomainError) error(e.status, e.message);
		throw e;
	}
};
