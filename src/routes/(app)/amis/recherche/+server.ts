import { json } from '@sveltejs/kit';
import { searchPeople } from '$lib/server/services/friends';
import type { RequestHandler } from './$types';

/** Recherche de pseudos (onglet Amis). */
export const GET: RequestHandler = async ({ url, locals }) => {
	const q = (url.searchParams.get('q') ?? '').slice(0, 30);
	return json({ people: await searchPeople(locals.user!.id, q) });
};
