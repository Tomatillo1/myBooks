import { error } from '@sveltejs/kit';
import { DomainError } from '$lib/server/errors';
import { friendIdOf, personOf, visibleFolderIds } from '$lib/server/services/friends';
import { listFolders } from '$lib/server/services/folders';
import { facets, list } from '$lib/server/services/library';
import { parseList, USERNAME_RE } from '$lib/server/validation';
import type { PageServerLoad } from './$types';

/** Bibliothèque d'un ami (lecture seule) : tout, une vue (wishlist…) ou un de ses dossiers « Amis ». */
export const load: PageServerLoad = async ({ params, url, locals }) => {
	if (!USERNAME_RE.test(params.pseudo)) error(404, 'Utilisateur introuvable');
	try {
		const friendId = await friendIdOf(locals.user!.id, params.pseudo);
		const visible = await visibleFolderIds(friendId);
		const filters = parseList(url.searchParams);
		const [p, items, f, folders] = await Promise.all([
			personOf(locals.user!.id, params.pseudo),
			list(friendId, filters, { visibleFolders: visible }),
			facets(friendId),
			listFolders(friendId)
		]);
		const folder = folders.find((x) => x.id === filters.folder && visible.includes(x.id)) ?? null;
		return {
			person: p.person,
			filters: folder ? filters : { ...filters, folder: null },
			items,
			facets: f,
			folder
		};
	} catch (e) {
		if (e instanceof DomainError) error(e.status, e.message);
		throw e;
	}
};
