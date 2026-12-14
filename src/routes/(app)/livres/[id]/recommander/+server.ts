import { error, json } from '@sveltejs/kit';
import { DomainError } from '$lib/server/errors';
import { recommend, recoTargets } from '$lib/server/services/social';
import { bookIdSchema, recommendSchema } from '$lib/server/validation';
import type { RequestHandler } from './$types';

/** Amis à qui recommander ce livre. */
export const GET: RequestHandler = async ({ params, locals }) => {
	if (!bookIdSchema.safeParse(params.id).success) error(404, 'Livre introuvable');
	return json({ friends: await recoTargets(locals.user!.id, params.id) });
};

/** Recommander ce livre à un ou plusieurs amis, avec un petit mot. */
export const POST: RequestHandler = async ({ params, request, locals }) => {
	if (!bookIdSchema.safeParse(params.id).success) error(404, 'Livre introuvable');
	const parsed = recommendSchema.safeParse(await request.json().catch(() => null));
	if (!parsed.success) error(400, parsed.error.issues[0]?.message ?? 'Requête invalide');
	try {
		const n = await recommend(
			locals.user!.id,
			params.id,
			parsed.data.usernames,
			parsed.data.message?.trim() || null
		);
		return json({ count: n });
	} catch (e) {
		if (e instanceof DomainError) error(e.status, e.message);
		throw e;
	}
};
