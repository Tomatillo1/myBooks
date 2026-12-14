import { error, redirect } from '@sveltejs/kit';
import { DomainError } from '$lib/server/errors';
import { friendProfile, personOf } from '$lib/server/services/friends';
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
		return { ...rest, profile: p.relation === 'friends' ? await friendProfile(id) : null };
	} catch (e) {
		if (e instanceof DomainError) error(e.status, e.message);
		throw e;
	}
};
