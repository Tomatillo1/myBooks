/**
 * Côté navigateur : appels « lecture » (lectures, avis, citations, défi)
 * et feuille « J'ai fini » ouverte depuis n'importe quelle page.
 */
import type { BookSummary } from '$lib/books';

/** Appel JSON ; lève une Error avec le message du serveur en cas d'échec. */
export async function api(
	method: 'POST' | 'PUT' | 'PATCH' | 'DELETE',
	url: string,
	data?: unknown
) {
	const r = await fetch(url, {
		method,
		headers: data === undefined ? undefined : { 'Content-Type': 'application/json' },
		body: data === undefined ? undefined : JSON.stringify(data)
	});
	if (!r.ok) {
		const msg = (await r.json().catch(() => null))?.message;
		throw new Error(msg ?? (r.status >= 500 ? 'Erreur du serveur, réessaie.' : 'Requête refusée'));
	}
	return (await r.json()).result;
}

/** Livre dont on vient de passer le statut à « Lu » : la feuille « J'ai fini » s'ouvre. */
export const finishing = $state<{ book: BookSummary | null }>({ book: null });

export function openFinish(book: BookSummary) {
	finishing.book = book;
}
