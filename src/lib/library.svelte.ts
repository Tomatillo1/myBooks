/**
 * Côté navigateur : enregistrement de la place d'un livre, avec toast et « Annuler ».
 */
import { invalidateAll } from '$app/navigation';
import { EMPTY_ENTRY, STATUS_META, type BookSummary, type Entry } from '$lib/books';
import { showToast } from '$lib/toast.svelte';
import { openFinish } from '$lib/reading.svelte';

export async function postEntry(bookId: string, e: Entry): Promise<Entry | null> {
	const r = await fetch('/bibliotheque/entree', {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify({ bookId, ...e })
	});
	if (!r.ok) throw new Error((await r.json().catch(() => null))?.message ?? 'Erreur');
	return (await r.json()).entry as Entry | null;
}

function describe(before: Entry | null, after: Entry | null): string {
	if (!after) return 'Retiré de ta bibliothèque';
	if (!before)
		return after.status
			? `Ajouté à ${STATUS_META[after.status].label}`
			: 'Ajouté à ta bibliothèque';
	if (after.status && after.status !== before.status)
		return `Déplacé dans ${STATUS_META[after.status].label}`;
	return 'Modifications enregistrées';
}

/**
 * Enregistre puis affiche un toast « Annuler » (5 s) qui remet l'état précédent.
 * `apply` met à jour l'affichage local (avant et après annulation).
 */
export async function saveWithUndo(
	book: Pick<BookSummary, 'id' | 'title'> & Partial<BookSummary>,
	before: Entry | null,
	next: Entry,
	apply: (e: Entry | null) => void,
	refresh = true
): Promise<boolean> {
	try {
		const after = await postEntry(book.id, next);
		apply(after);
		showToast({
			title: describe(before, after),
			sub: book.title,
			action: {
				label: 'Annuler',
				run: async () => {
					const restored = await postEntry(book.id, before ?? EMPTY_ENTRY);
					apply(restored);
					if (refresh) await invalidateAll();
				}
			}
		});
		if (refresh) await invalidateAll();
		// Passage en « Lu » : feuille « J'ai fini » (date, note, avis — ou « Plus tard »)
		if (after?.status === 'LU' && before?.status !== 'LU')
			openFinish({
				id: book.id,
				title: book.title,
				authors: book.authors ?? [],
				year: book.year ?? null,
				coverUrl: book.coverUrl ?? null,
				isbn13: book.isbn13 ?? null
			});
		return true;
	} catch {
		showToast({
			tone: 'error',
			title: 'Échec de l’enregistrement',
			sub: 'Vérifie ta connexion et réessaie.'
		});
		return false;
	}
}
