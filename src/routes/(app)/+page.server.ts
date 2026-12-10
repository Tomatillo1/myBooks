import { counts, facets, home, list } from '$lib/server/services/library';
import { parseList } from '$lib/server/validation';
import type { PageServerLoad } from './$types';

/** Bibliothèque : accueil (sections) sans « ?vue= », sinon une liste filtrée. */
export const load: PageServerLoad = async ({ url, locals }) => {
	const userId = locals.user!.id;
	if (!url.searchParams.has('vue')) {
		const [c, sections] = await Promise.all([counts(userId), home(userId)]);
		return { counts: c, mode: 'home' as const, sections };
	}
	const filters = parseList(url.searchParams);
	const [c, items, f] = await Promise.all([counts(userId), list(userId, filters), facets(userId)]);
	return { counts: c, mode: 'list' as const, filters, items, facets: f };
};
