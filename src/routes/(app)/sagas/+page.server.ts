import { missingTomes, mySagas, resolvePending } from '$lib/server/services/sagas';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals }) => {
	const userId = locals.user!.id;
	const read = async () => {
		const sagas = await mySagas(userId);
		return { sagas, missing: await missingTomes(userId, sagas) };
	};
	// Affichage immédiat ; la recherche Wikidata de quelques livres pas encore vérifiés suit
	// en arrière-plan, et la page se met à jour seulement si de nouvelles sagas sont trouvées
	const before = await read();
	const later = resolvePending(userId, 6)
		.then(async (n) => {
			if (!n) return null;
			const after = await read();
			return after.sagas.length !== before.sagas.length ||
				after.missing.length !== before.missing.length
				? after
				: null;
		})
		.catch(() => null);
	return { content: before, later };
};
