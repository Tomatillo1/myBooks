import { error } from '@sveltejs/kit';
import { getBook, searchMore } from '$lib/server/books/catalog';
import { googleEnabled } from '$lib/server/books/sources';
import { entryOf } from '$lib/server/services/library';
import { friendsWithBook } from '$lib/server/services/friends';
import { isMyManualBook } from '$lib/server/services/manual';
import { bookReading } from '$lib/server/services/reading';
import { bookSagaInfo } from '$lib/server/services/sagas';
import { bookIdSchema } from '$lib/server/validation';
import { normalize } from '$lib/server/books/fuzzy';
import type { BookDetail, BookSummary } from '$lib/books';
import type { PageServerLoad } from './$types';

/** Autres livres du même auteur. */
async function sameAuthor(author: string, exclude: string): Promise<BookSummary[]> {
	if (!author) return [];
	const page = await searchMore(googleEnabled() ? 'google' : 'ol', {
		q: author,
		type: 'author',
		lang: 'all',
		sort: 'relevance',
		start: 0,
		limit: 15
	});
	return page.items.filter((b) => b.id !== exclude).slice(0, 10);
}

/** Autres éditions : même titre, même auteur (poche, grand format, autres langues…). */
async function editions(book: BookDetail): Promise<BookSummary[]> {
	const author = book.authors[0] ?? '';
	const google = googleEnabled();
	const page = await searchMore(google ? 'google' : 'ol', {
		q: google ? `intitle:"${book.title}"${author ? ` inauthor:"${author}"` : ''}` : book.title,
		type: google ? 'all' : 'title',
		lang: 'all',
		sort: 'relevance',
		start: 0,
		limit: 15
	});
	const t = normalize(book.title);
	return page.items
		.filter((b) => b.id !== book.id && normalize(b.title).startsWith(t.slice(0, 12)))
		.slice(0, 10);
}

export const load: PageServerLoad = async ({ params, locals, url }) => {
	// Copie hors ligne (service worker) : fiche sans les recherches externes (Google, Wikidata)
	const light = url.searchParams.has('hors-ligne');
	if (!bookIdSchema.safeParse(params.id).success) error(404, 'Livre introuvable');
	const [book, entry, reading, editable] = await Promise.all([
		getBook(params.id),
		entryOf(locals.user!.id, params.id),
		bookReading(locals.user!.id, params.id),
		isMyManualBook(locals.user!.id, params.id)
	]);
	if (!book) error(404, 'Livre introuvable');
	return {
		book,
		entry,
		reading,
		editable,
		// Promesses non attendues : SvelteKit les envoie dès qu'elles sont prêtes (fiche affichée tout de suite)
		sameAuthor: light
			? Promise.resolve([])
			: sameAuthor(book.authors[0] ?? '', book.id).catch(() => []),
		editions:
			light || params.id.startsWith('m_') ? Promise.resolve([]) : editions(book).catch(() => []),
		saga: bookSagaInfo(locals.user!.id, book, light).catch(() => null),
		// « Chez mes amis »
		friends: friendsWithBook(locals.user!.id, book.id).catch(() => [])
	};
};
