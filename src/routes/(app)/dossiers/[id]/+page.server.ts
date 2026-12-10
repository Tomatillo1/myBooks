import { error } from '@sveltejs/kit';
import { getFolder } from '$lib/server/services/folders';
import { facets, list } from '$lib/server/services/library';
import { folderIdSchema, parseList } from '$lib/server/validation';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ params, url, locals }) => {
	const userId = locals.user!.id;
	if (!folderIdSchema.safeParse(params.id).success) error(404, 'Dossier introuvable');
	const folder = await getFolder(userId, params.id);
	if (!folder) error(404, 'Dossier introuvable');
	const filters = { ...parseList(url.searchParams), folder: folder.id };
	const [items, f] = await Promise.all([list(userId, filters), facets(userId)]);
	return { folder, filters, items, facets: f };
};
