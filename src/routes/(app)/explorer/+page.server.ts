import { MAX_RESULTS, search } from '$lib/server/books/catalog';
import { entriesFor } from '$lib/server/services/library';
import { parseExplore } from '$lib/server/validation';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ url, locals }) => {
	const params = parseExplore(url.searchParams);
	const userId = locals.user!.id;
	// Promesse non attendue : la page s'affiche tout de suite, les résultats arrivent ensuite
	const result = params.q
		? search(params).then(async (r) => ({
				...r,
				entries: await entriesFor(
					userId,
					r.items.map((b) => b.id)
				)
			}))
		: null;
	return { params, result, max: MAX_RESULTS };
};
