import { missingTomes, mySagas, resolvePending } from '$lib/server/services/sagas';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals }) => {
	const userId = locals.user!.id;
	// Promesse non attendue : la recherche des sagas (Wikidata) peut prendre plusieurs secondes
	const content = resolvePending(userId, 6)
		.catch(() => 0)
		.then(async () => {
			const sagas = await mySagas(userId);
			return { sagas, missing: await missingTomes(userId, sagas) };
		});
	return { content };
};
