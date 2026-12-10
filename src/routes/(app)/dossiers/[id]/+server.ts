import { error, json } from '@sveltejs/kit';
import { DomainError } from '$lib/server/errors';
import { deleteFolder, updateFolder } from '$lib/server/services/folders';
import { folderIdSchema, folderSchema } from '$lib/server/validation';
import type { RequestHandler } from './$types';

async function run(fn: () => Promise<unknown>) {
	try {
		await fn();
		return json({ ok: true });
	} catch (e) {
		if (e instanceof DomainError) error(e.status, e.message);
		throw e;
	}
}

/** Modifie un dossier (nom, icône, couleur, visibilité). */
export const PATCH: RequestHandler = async ({ params, request, locals }) => {
	if (!folderIdSchema.safeParse(params.id).success) error(404, 'Dossier introuvable');
	const parsed = folderSchema.safeParse(await request.json().catch(() => null));
	if (!parsed.success) error(400, parsed.error.issues[0]?.message ?? 'Requête invalide');
	return run(() => updateFolder(locals.user!.id, params.id, parsed.data));
};

/** Supprime un dossier (les livres restent dans la bibliothèque s'ils ont un statut, Possédé ou Wishlist). */
export const DELETE: RequestHandler = async ({ params, locals }) => {
	if (!folderIdSchema.safeParse(params.id).success) error(404, 'Dossier introuvable');
	return run(() => deleteFolder(locals.user!.id, params.id));
};
