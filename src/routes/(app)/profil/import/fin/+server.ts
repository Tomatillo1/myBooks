import { run } from '$lib/server/http';
import { mergeImportSagas } from '$lib/server/services/importer';
import type { RequestHandler } from './$types';

/** Fin d'import : regroupe les sagas créées en double pendant l'import. */
export const POST: RequestHandler = async ({ locals }) =>
	run(() => mergeImportSagas(locals.user!.id));
