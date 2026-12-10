<script lang="ts">
	/** Couverture d'un livre (2:3), avec une couverture « maison » si l'image manque ou ne charge pas. */
	type Props = {
		book: { title: string; authors: string[]; coverUrl: string | null };
		width?: number;
		class?: string;
		eager?: boolean;
	};
	let { book, width = 96, class: cls = '', eager = false }: Props = $props();
	let failed = $state(false);
	const PALETTE = ['#3E5C8A', '#7A4B3A', '#5F7F5A', '#6B6A3A', '#4B3A6B', '#8A5A2B'];
	const tint = $derived(
		PALETTE[[...book.title].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % PALETTE.length]
	);
</script>

<div class="cover {cls}" style:width="{width}px" style:--tint={tint}>
	{#if book.coverUrl && !failed}
		<img
			src={book.coverUrl}
			alt=""
			loading={eager ? 'eager' : 'lazy'}
			decoding="async"
			referrerpolicy="no-referrer"
			onerror={() => (failed = true)}
		/>
	{:else}
		<span class="cover-fallback" style:font-size="{Math.max(9, width / 9)}px">
			<b>{book.title}</b>{#if book.authors[0]}<small>{book.authors[0]}</small>{/if}
		</span>
	{/if}
</div>
