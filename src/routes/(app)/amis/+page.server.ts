import { friendsPage } from '$lib/server/services/friends';
import { feed, recos } from '$lib/server/services/social';
import type { PageServerLoad } from './$types';

/** Onglet Amis : fil d'activité, amis et demandes, recommandations. */
export const load: PageServerLoad = async ({ locals, url }) => {
	const me = locals.user!.id;
	const [people, f, r] = await Promise.all([friendsPage(me), feed(me, null), recos(me)]);
	// Sans « ?onglet= » : on ouvre là où la pastille nous appelle (demande, puis recommandation), sinon le fil
	const tab =
		url.searchParams.get('onglet') ??
		(people.received.length
			? 'amis'
			: r.received.some((x) => !x.seen && x.status === 'NEW')
				? 'recos'
				: 'fil');
	return {
		...people,
		feed: f,
		recos: r,
		tab: (tab === 'amis' || tab === 'recos' ? tab : 'fil') as 'fil' | 'amis' | 'recos'
	};
};
