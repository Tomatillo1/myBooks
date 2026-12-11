import { todayParis } from '$lib/reading';
import { stats } from '$lib/server/services/reading';
import type { PageServerLoad } from './$types';

/** Statistiques : « ?annee=2026 » (année en cours par défaut) ou « ?annee=tout ». */
export const load: PageServerLoad = async ({ url, locals }) => {
	const p = url.searchParams.get('annee');
	const current = Number(todayParis().slice(0, 4));
	const year = p === 'tout' ? null : /^\d{4}$/.test(p ?? '') ? Number(p) : current;
	return { stats: await stats(locals.user!.id, year), current };
};
