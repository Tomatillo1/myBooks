import { counts, facets, home, list } from '$lib/server/services/library';
import { mySagas, resolvePending } from '$lib/server/services/sagas';
import { parseList } from '$lib/server/validation';
import type { PageServerLoad } from './$types';

/** Bibliothèque : accueil (sections) sans « ?vue= », sinon une liste filtrée. */
export const load: PageServerLoad = async ({ url, locals }) => {
	const userId = locals.user!.id;
	if (!url.searchParams.has('vue')) {
		const [c, sections] = await Promise.all([counts(userId), home(userId)]);
		// Sagas : arrivent après l'affichage (la 1re recherche Wikidata d'un livre peut être lente)
		const sagas = resolvePending(userId, 4)
			.catch(() => 0)
			.then(() => mySagas(userId))
			.catch(() => []);
		return { counts: c, mode: 'home' as const, sections, sagas };
	}
	const filters = parseList(url.searchParams);
	const [c, items, f] = await Promise.all([counts(userId), list(userId, filters), facets(userId)]);
	return { counts: c, mode: 'list' as const, filters, items, facets: f };
};
