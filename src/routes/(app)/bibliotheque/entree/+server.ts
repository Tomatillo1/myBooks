import { error, json } from '@sveltejs/kit';
import { DomainError } from '$lib/server/errors';
import { saveEntry } from '$lib/server/services/library';
import { entrySchema } from '$lib/server/validation';
import type { RequestHandler } from './$types';

/**
 * Enregistre la place d'un livre dans ma bibliothèque (statut, Possédé, Wishlist).
 * Corps JSON { bookId, status, owned, wishlist } ; tout à faux/null = retirer le livre.
 */
export const POST: RequestHandler = async ({ request, locals }) => {
	const parsed = entrySchema.safeParse(await request.json().catch(() => null));
	if (!parsed.success) error(400, 'Requête invalide');
	const { bookId, ...entry } = parsed.data;
	try {
		return json({ entry: await saveEntry(locals.user!.id, bookId, entry) });
	} catch (e) {
		if (e instanceof DomainError) error(e.status, e.message);
		throw e;
	}
};
