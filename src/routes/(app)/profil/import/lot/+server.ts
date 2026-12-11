import { body, run } from '$lib/server/http';
import { importFolder, importRows } from '$lib/server/services/importer';
import { importSchema } from '$lib/server/validation';
import type { RequestHandler } from './$types';

// Recherches dans les catalogues et Wikidata : un lot peut prendre du temps
export const config = { maxDuration: 60 };

/** Import Babelio : { folderId, rows } → résultat ligne par ligne (+ dossier créé au premier lot). */
export const POST: RequestHandler = async ({ request, locals }) => {
	const { folderId, rows } = await body(request, importSchema);
	const userId = locals.user!.id;
	return run(async () => {
		const folder = folderId ?? (await importFolder(userId));
		return { folderId: folder, results: await importRows(userId, folder, rows) };
	});
};
