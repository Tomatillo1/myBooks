import type { ManualInitial } from '$lib/books';
import { toIsbn13 } from '$lib/isbn';
import { sagaChoices } from '$lib/server/services/manual';
import type { PageServerLoad } from './$types';

/** « Ajouter à la main » : ?isbn= (depuis le scanner) ou ?titre= (depuis une recherche sans résultat). */
export const load: PageServerLoad = async ({ url, locals }) => {
	const q = url.searchParams;
	const initial: ManualInitial = {
		title: (q.get('titre') ?? '').slice(0, 300),
		subtitle: null,
		authors: [],
		isbn: toIsbn13(q.get('isbn') ?? ''),
		publisher: null,
		year: null,
		pageCount: null,
		genre: null,
		description: null,
		language: 'fr',
		coverImageId: null,
		coverUrl: null,
		saga: null
	};
	return {
		initial,
		sagas: await sagaChoices(locals.user!.id),
		fromScanner: q.get('retour') === 'scanner'
	};
};
