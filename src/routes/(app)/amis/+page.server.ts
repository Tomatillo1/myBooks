import { friendsPage } from '$lib/server/services/friends';
import { feed, recos } from '$lib/server/services/social';
import type { PageServerLoad } from './$types';

/** Onglet Amis : fil d'activité, amis et demandes, recommandations. */
export const load: PageServerLoad = async ({ locals, url }) => {
	const me = locals.user!.id;
	const [people, f, r] = await Promise.all([friendsPage(me), feed(me, null), recos(me)]);
	const tab = url.searchParams.get('onglet');
	return {
		...people,
		feed: f,
		recos: r,
		tab: (tab === 'amis' || tab === 'recos' ? tab : 'fil') as 'fil' | 'amis' | 'recos'
	};
};
