import { counts, facets, home, list } from '$lib/server/services/library';
import { challengeOf } from '$lib/server/services/reading';
import { mySagas, resolvePending } from '$lib/server/services/sagas';
import { parseList } from '$lib/server/validation';
import type { PageServerLoad } from './$types';

/** Bibliothèque : accueil (sections) sans « ?vue= », sinon une liste filtrée. */
export const load: PageServerLoad = async ({ url, locals }) => {
	const userId = locals.user!.id;
	if (!url.searchParams.has('vue')) {
		const [c, sections, challenge] = await Promise.all([
			counts(userId),
			home(userId),
			challengeOf(userId)
		]);
		const sagas = mySagas(userId).catch(() => []);
		// Recherche Wikidata de quelques livres pas encore vérifiés, sans retarder l'affichage
		const pending = resolvePending(userId, 4).catch(() => 0);
		return { counts: c, mode: 'home' as const, sections, sagas, pending, challenge };
	}
	const filters = parseList(url.searchParams);
	const [c, items, f] = await Promise.all([counts(userId), list(userId, filters), facets(userId)]);
	return { counts: c, mode: 'list' as const, filters, items, facets: f, challenge: null };
};
