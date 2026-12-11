import { body, run } from '$lib/server/http';
import { addMany } from '$lib/server/services/scan';
import { batchSchema } from '$lib/server/validation';
import type { RequestHandler } from './$types';

/** Mode série : { bookIds, status, owned, wishlist, folders } → mêmes réglages pour tous. */
export const POST: RequestHandler = async ({ request, locals }) => {
	const { bookIds, ...entry } = await body(request, batchSchema);
	return run(() => addMany(locals.user!.id, [...new Set(bookIds)], entry));
};
