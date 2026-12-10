<script lang="ts">
	import {
		EMPTY_ENTRY,
		authorsLabel,
		isKept,
		type BookSagaInfo,
		type BookSummary,
		type Entry,
		type Status
	} from '$lib/books';
	import { saveWithUndo } from '$lib/library.svelte';
	import Cover from './Cover.svelte';
	import EntryFields from './EntryFields.svelte';
	import Icon from './Icon.svelte';
	import Sheet from './Sheet.svelte';

	/** Feuille d'ajout / modification rapide : statut (facultatif), Possédé, Wishlist, dossiers. */
	type Props = {
		book: BookSummary | null;
		entry: Entry | null;
		onclose: () => void;
		onsaved: (bookId: string, e: Entry | null) => void;
		/** Recharger les données de la page après l'enregistrement (compteurs, listes). */
		refresh?: boolean;
		/** Saga du livre (fiche) : encart « N tomes pas encore chez toi · Ajouter » */
		saga?: BookSagaInfo | null;
		onsaga?: () => void;
	};
	let { book, entry, onclose, onsaved, refresh = true, saga = null, onsaga }: Props = $props();

	let status = $state<Status | null>(null);
	let owned = $state(false);
	let wishlist = $state(false);
	let folders = $state<string[]>([]);
	let busy = $state(false);

	// Brouillon réinitialisé à chaque ouverture
	$effect(() => {
		if (!book) return;
		const e = entry ?? EMPTY_ENTRY;
		status = e.status;
		owned = e.owned;
		wishlist = e.wishlist;
		folders = [...e.folders];
	});

	const draft = $derived<Entry>({ status, owned, wishlist, folders });
	const empty = $derived(!isKept(draft));

	async function save(next: Entry) {
		if (!book) return;
		busy = true;
		const b = book;
		const ok = await saveWithUndo(b, entry, next, (e) => onsaved(b.id, e), refresh);
		busy = false;
		if (ok) onclose();
	}
</script>

<Sheet open={!!book} label="Ajouter à ma bibliothèque" {onclose}>
	{#if book}
		<div class="add-head">
			<Cover {book} width={50} />
			<div>
				<b>{book.title}</b>
				<span>{authorsLabel(book.authors)}{book.year ? ` · ${book.year}` : ''}</span>
			</div>
		</div>

		<EntryFields bind:status bind:owned bind:wishlist bind:folders />

		{#if entry && saga && saga.missing > 0 && onsaga}
			<button type="button" class="saga-encart" onclick={onsaga}>
				<Icon name="stack" />
				<span
					><b>{saga.name}</b> · {saga.missing} tome{saga.missing > 1 ? 's' : ''} pas encore chez toi</span
				>
				<span class="link">Ajouter</span>
			</button>
		{/if}

		<div style="height:16px"></div>
		{#if entry}
			<button
				class="btn btn-primary"
				type="button"
				disabled={busy || empty}
				onclick={() => save(draft)}>Enregistrer</button
			>
			<button
				class="btn btn-link danger"
				type="button"
				disabled={busy}
				onclick={() => save(EMPTY_ENTRY)}><Icon name="trash" />Retirer de ma bibliothèque</button
			>
		{:else}
			<button
				class="btn btn-primary"
				type="button"
				disabled={busy || empty}
				onclick={() => save(draft)}
				>{empty
					? 'Choisis un statut, Possédé, Wishlist ou un dossier'
					: 'Ajouter à ma bibliothèque'}</button
			>
		{/if}
	{/if}
</Sheet>
