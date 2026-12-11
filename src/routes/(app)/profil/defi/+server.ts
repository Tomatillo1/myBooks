import { body, run } from '$lib/server/http';
import { setChallenge } from '$lib/server/services/reading';
import { challengeSchema } from '$lib/server/validation';
import type { RequestHandler } from './$types';

/** Défi annuel : { year, goal } ; goal null = pas de défi. */
export const PUT: RequestHandler = async ({ request, locals }) => {
	const c = await body(request, challengeSchema);
	return run(() => setChallenge(locals.user!.id, c.year, c.goal));
};
