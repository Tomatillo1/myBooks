import { MAX_RESULTS, search } from '$lib/server/books/catalog';
import { entriesFor } from '$lib/server/services/library';
import { parseExplore } from '$lib/server/validation';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ url, locals }) => {
	const params = parseExplore(url.searchParams);
	if (!params.q) return { params, result: null, entries: {}, max: MAX_RESULTS };
	const result = await search(params);
	const entries = await entriesFor(
		locals.user!.id,
		result.items.map((b) => b.id)
	);
	return { params, result, entries, max: MAX_RESULTS };
};
