import { myQuotes } from '$lib/server/services/reading';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals }) => ({
	quotes: await myQuotes(locals.user!.id)
});
