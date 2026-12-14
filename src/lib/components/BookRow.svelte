<script lang="ts">
	import { resolve } from '$app/paths';
	import { authorsLabel, type BookSummary, type Entry } from '$lib/books';
	import Cover from './Cover.svelte';
	import Icon from './Icon.svelte';
	import PlusButton from './PlusButton.svelte';
	import Stars from './Stars.svelte';
	import StatusPill from './StatusPill.svelte';

	type Props = {
		book: BookSummary & { rating?: number | null };
		entry: Entry | null;
		/** Absent : lecture seule (bibliothèque d'un ami) */
		onedit?: () => void;
	};
	let { book, entry, onedit }: Props = $props();
</script>

<div class="book-row">
	<a class="book-row-link" href={resolve(`/livres/${book.id}`)}>
		<Cover {book} width={50} />
		<span class="book-row-txt">
			<b
				>{book.title}{#if entry?.wishlist}<Icon name="heart" fill class="heart" />{/if}</b
			>
			<span>{authorsLabel(book.authors)}{book.year ? ` · ${book.year}` : ''}</span>
			{#if book.rating}<Stars value={book.rating} size={12} />{/if}
		</span>
	</a>
	{#if !onedit}
		{#if entry?.status}<StatusPill status={entry.status} small />{/if}
	{:else if entry?.status}
		<button class="pill-btn" type="button" onclick={onedit} aria-label="Modifier"
			><StatusPill status={entry.status} small /></button
		>
	{:else if entry}
		<button class="round-edit" type="button" onclick={onedit} aria-label="Modifier"
			><Icon
				name={entry.owned ? 'books' : entry.wishlist ? 'heart' : 'folder'}
				fill={entry.owned || entry.wishlist}
			/></button
		>
	{:else}
		<PlusButton onclick={onedit} />
	{/if}
</div>
