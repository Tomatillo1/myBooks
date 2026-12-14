import { json } from '@sveltejs/kit';
import { markRecosSeen } from '$lib/server/services/social';
import type { RequestHandler } from './$types';

/** Onglet Recommandations ouvert : la pastille s'éteint. */
export const POST: RequestHandler = async ({ locals }) => {
	await markRecosSeen(locals.user!.id);
	return json({ ok: true });
};
