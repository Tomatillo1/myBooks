<script lang="ts">
	import { resolve } from '$app/paths';
	import type { BookSummary, Entry } from '$lib/books';
	import Cover from './Cover.svelte';
	import Icon from './Icon.svelte';
	import StatusPill from './StatusPill.svelte';

	/** Couverture cliquable (grilles et rangées), avec pastille de statut et cœur Wishlist. */
	type Props = { book: BookSummary; entry?: Entry | null; width?: number; caption?: boolean };
	let { book, entry = null, width = 96, caption = false }: Props = $props();
</script>

<a class="book-tile" href={resolve(`/livres/${book.id}`)} style:width="{width}px">
	<span class="book-tile-cover">
		<Cover {book} {width} />
		{#if entry?.status}<span class="tile-pill"><StatusPill status={entry.status} small /></span
			>{/if}
		{#if entry?.wishlist}<span class="tile-heart"><Icon name="heart" fill /></span>{/if}
	</span>
	{#if caption}
		<b>{book.title}</b>
		<small>{book.authors[0] ?? ''}</small>
	{/if}
</a>
