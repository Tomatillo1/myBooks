import { error, json } from '@sveltejs/kit';
import { DomainError } from '$lib/server/errors';
import { createFolder } from '$lib/server/services/folders';
import { folderSchema } from '$lib/server/validation';
import type { RequestHandler } from './$types';

/** Crée un dossier (corps JSON : name, icon, color, visibility). */
export const POST: RequestHandler = async ({ request, locals }) => {
	const parsed = folderSchema.safeParse(await request.json().catch(() => null));
	if (!parsed.success) error(400, parsed.error.issues[0]?.message ?? 'Requête invalide');
	try {
		return json({ folder: await createFolder(locals.user!.id, parsed.data) });
	} catch (e) {
		if (e instanceof DomainError) error(e.status, e.message);
		throw e;
	}
};
