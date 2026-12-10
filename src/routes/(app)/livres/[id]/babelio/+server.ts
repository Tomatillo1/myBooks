import { error, redirect } from '@sveltejs/kit';
import { babelioLink } from '$lib/books';
import { getBook } from '$lib/server/books/catalog';
import { bookIdSchema } from '$lib/server/validation';
import type { RequestHandler } from './$types';

/** Page Babelio déjà trouvée pour un livre (mémoire de l'instance). */
const found = new Map<string, string>();

/**
 * La recherche Babelio n'accepte que les formulaires envoyés (POST) : un simple lien tombe en 404.
 * On fait donc la recherche ici (ISBN, puis titre + auteur) et on redirige vers la page du livre.
 */
async function searchBabelio(q: string): Promise<string | null> {
	const form = new FormData();
	form.set('Recherche', q);
	form.set('recherche', '');
	const r = await fetch('https://www.babelio.com/recherche.php', {
		method: 'POST',
		body: form,
		headers: { 'User-Agent': 'Mozilla/5.0 (compatible; myBooks)' },
		signal: AbortSignal.timeout(6000)
	});
	if (!r.ok) return null;
	// Le premier lien /livres/ sans « utm » est le premier résultat (les autres sont des pubs)
	const m = (await r.text()).match(/href="(\/livres\/[^"?]+)"/);
	return m ? `https://www.babelio.com${m[1]}` : null;
}

export const GET: RequestHandler = async ({ params }) => {
	if (!bookIdSchema.safeParse(params.id).success) error(404, 'Livre introuvable');
	let url = found.get(params.id);
	if (!url) {
		const book = await getBook(params.id);
		if (!book) error(404, 'Livre introuvable');
		const queries = [book.isbn13, `${book.title} ${book.authors[0] ?? ''}`.trim()].filter(
			(q): q is string => !!q
		);
		for (const q of queries) {
			url = (await searchBabelio(q).catch(() => null)) ?? undefined;
			if (url) break;
		}
		// Pas trouvé sur Babelio : recherche Google limitée à Babelio
		if (!url) return redirect(302, babelioLink(book));
		found.set(params.id, url);
	}
	redirect(302, url);
};
