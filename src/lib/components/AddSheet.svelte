<script lang="ts">
	import {
		STATUSES,
		STATUS_META,
		authorsLabel,
		type BookSummary,
		type Entry,
		type Status
	} from '$lib/books';
	import { saveWithUndo } from '$lib/library.svelte';
	import Cover from './Cover.svelte';
	import Icon from './Icon.svelte';
	import Sheet from './Sheet.svelte';

	/**
	 * Feuille d'ajout / modification rapide : statut (facultatif), Possédé, Wishlist.
	 * Les dossiers arrivent à l'étape 2.
	 */
	type Props = {
		book: BookSummary | null;
		entry: Entry | null;
		onclose: () => void;
		onsaved: (bookId: string, e: Entry | null) => void;
		/** Recharger les données de la page après l'enregistrement (compteurs, listes). */
		refresh?: boolean;
	};
	let { book, entry, onclose, onsaved, refresh = true }: Props = $props();

	let status = $state<Status | null>(null);
	let owned = $state(false);
	let wishlist = $state(false);
	let busy = $state(false);

	// Brouillon réinitialisé à chaque ouverture
	$effect(() => {
		if (!book) return;
		status = entry?.status ?? null;
		owned = entry?.owned ?? false;
		wishlist = entry?.wishlist ?? false;
	});

	const empty = $derived(!status && !owned && !wishlist);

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

		<div class="label-row">
			Statut <span>· facultatif, touche à nouveau pour l’enlever</span>
		</div>
		<div class="status-grid">
			{#each STATUSES as s (s)}
				{@const m = STATUS_META[s]}
				<button
					type="button"
					class="status-tile"
					class:on={status === s}
					style:--st={m.color}
					aria-pressed={status === s}
					onclick={() => (status = status === s ? null : s)}
				>
					<Icon name={m.icon} />
					<span>{m.label}</span>
				</button>
			{/each}
		</div>
		<div class="toggle-row">
			<button
				type="button"
				class="toggle-tile"
				class:on={owned}
				aria-pressed={owned}
				onclick={() => (owned = !owned)}><Icon name="books" fill={owned} />Possédé</button
			>
			<button
				type="button"
				class="toggle-tile"
				class:on={wishlist}
				aria-pressed={wishlist}
				onclick={() => (wishlist = !wishlist)}><Icon name="heart" fill={wishlist} />Wishlist</button
			>
		</div>
		<p class="sheet-note"><Icon name="folder" />Les dossiers arrivent à la prochaine étape.</p>

		{#if entry}
			<button
				class="btn btn-primary"
				type="button"
				disabled={busy || empty}
				onclick={() => save({ status, owned, wishlist })}>Enregistrer</button
			>
			<button
				class="btn btn-link danger"
				type="button"
				disabled={busy}
				onclick={() => save({ status: null, owned: false, wishlist: false })}
				><Icon name="trash" />Retirer de ma bibliothèque</button
			>
		{:else}
			<button
				class="btn btn-primary"
				type="button"
				disabled={busy || empty}
				onclick={() => save({ status, owned, wishlist })}
				>{empty ? 'Choisis un statut, Possédé ou Wishlist' : 'Ajouter à ma bibliothèque'}</button
			>
		{/if}
	{/if}
</Sheet>
