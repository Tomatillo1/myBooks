import { error } from '@sveltejs/kit';
import { DomainError } from '$lib/server/errors';
import { friendIdOf, personOf } from '$lib/server/services/friends';
import { commonBooks } from '$lib/server/services/social';
import { USERNAME_RE } from '$lib/server/validation';
import type { PageServerLoad } from './$types';

/** Livres en commun avec un ami, nos deux notes côte à côte. */
export const load: PageServerLoad = async ({ params, locals }) => {
	if (!USERNAME_RE.test(params.pseudo)) error(404, 'Utilisateur introuvable');
	try {
		const me = locals.user!.id;
		const friendId = await friendIdOf(me, params.pseudo);
		const [p, books] = await Promise.all([personOf(me, params.pseudo), commonBooks(me, friendId)]);
		return { person: p.person, books };
	} catch (e) {
		if (e instanceof DomainError) error(e.status, e.message);
		throw e;
	}
};
