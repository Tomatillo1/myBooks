import { error, json } from '@sveltejs/kit';
import { toIsbn13 } from '$lib/isbn';
import { DomainError } from '$lib/server/errors';
import { lookupIsbn } from '$lib/server/services/scan';
import type { RequestHandler } from './$types';

/** GET /scanner/isbn?code=978… → { isbn, hit: { book, entry } | null } */
export const GET: RequestHandler = async ({ url, locals }) => {
	const isbn = toIsbn13(url.searchParams.get('code') ?? '');
	if (!isbn) error(400, 'Ce code n’est pas un ISBN valide');
	try {
		return json({ isbn, hit: await lookupIsbn(locals.user!.id, isbn) });
	} catch (e) {
		if (e instanceof DomainError) error(e.status, e.message);
		throw e;
	}
};
