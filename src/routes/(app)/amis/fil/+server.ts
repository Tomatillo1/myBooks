import { json } from '@sveltejs/kit';
import { feed } from '$lib/server/services/social';
import type { RequestHandler } from './$types';

/** Fil d'activité : page suivante (« Voir plus »). */
export const GET: RequestHandler = async ({ url, locals }) => {
	const t = Date.parse(url.searchParams.get('avant') ?? '');
	return json(await feed(locals.user!.id, Number.isNaN(t) ? null : new Date(t)));
};
