import { z } from 'zod';
import { body, run } from '$lib/server/http';
import { createManualBook } from '$lib/server/services/manual';
import { entryFieldsSchema, manualBookSchema } from '$lib/server/validation';
import type { RequestHandler } from './$types';

/** Nouveau livre ajouté à la main : { book, entry }. */
export const POST: RequestHandler = async ({ request, locals }) => {
	const { book, entry } = await body(
		request,
		z.object({ book: manualBookSchema, entry: entryFieldsSchema })
	);
	return run(() => createManualBook(locals.user!.id, book, entry));
};
