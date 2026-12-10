import { error, json } from '@sveltejs/kit';
import { z } from 'zod';
import { MAX_RESULTS, PAGE_SIZE, searchMore } from '$lib/server/books/catalog';
import { entriesFor } from '$lib/server/services/library';
import { parseExplore } from '$lib/server/validation';
import type { RequestHandler } from './$types';

/** « Afficher 20 de plus » : page suivante de la même recherche (même source, requête corrigée). */
export const GET: RequestHandler = async ({ url, locals }) => {
	const params = parseExplore(url.searchParams);
	const start = z.coerce
		.number()
		.int()
		.min(PAGE_SIZE)
		.max(MAX_RESULTS)
		.safeParse(url.searchParams.get('start'));
	const source = z.enum(['google', 'ol']).safeParse(url.searchParams.get('src'));
	if (!params.q || !start.success || !source.success) error(400, 'Requête invalide');
	const page = await searchMore(source.data, { ...params, start: start.data, limit: PAGE_SIZE });
	return json({
		items: page.items,
		entries: await entriesFor(
			locals.user!.id,
			page.items.map((b) => b.id)
		)
	});
};
