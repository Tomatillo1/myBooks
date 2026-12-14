import { error, redirect } from '@sveltejs/kit';
import { DomainError } from '$lib/server/errors';
import { friendProfile, personOf } from '$lib/server/services/friends';
import { commonCount } from '$lib/server/services/social';
import { USERNAME_RE } from '$lib/server/validation';
import type { PageServerLoad } from './$types';

/** Profil d'un compte : tout pour un ami, seulement pseudo + photo sinon (profils privés). */
export const load: PageServerLoad = async ({ params, locals }) => {
	if (!USERNAME_RE.test(params.pseudo)) error(404, 'Utilisateur introuvable');
	const me = locals.user!.id;
	try {
		const p = await personOf(me, params.pseudo);
		if (p.relation === 'self') redirect(303, '/profil');
		const { id, ...rest } = p;
		const friends = p.relation === 'friends';
		const [profile, common] = friends
			? await Promise.all([friendProfile(id), commonCount(me, id)])
			: [null, 0];
		return { ...rest, profile, common };
	} catch (e) {
		if (e instanceof DomainError) error(e.status, e.message);
		throw e;
	}
};
