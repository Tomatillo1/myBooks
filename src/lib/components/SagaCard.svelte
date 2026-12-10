<script lang="ts">
	import { resolve } from '$app/paths';
	import { sagaSlug, type SagaProgress } from '$lib/books';
	import Icon from './Icon.svelte';

	/** Saga : mosaïque de couvertures, « 4/7 lus », barre dorée, « 5/7 possédés · 2 manquants ». */
	let { saga }: { saga: SagaProgress } = $props();
	const missing = $derived(saga.total - saga.have);
</script>

<a class="saga-card" href={resolve(`/sagas/${sagaSlug(saga.id)}`)}>
	<span class="saga-mosaic">
		{#each [0, 1, 2, 3] as i (i)}
			{#if saga.covers[i]}<img
					src={saga.covers[i]}
					alt=""
					loading="lazy"
					referrerpolicy="no-referrer"
				/>
			{:else}<span></span>{/if}
		{/each}
	</span>
	<span class="saga-txt">
		<b>{saga.name}</b>
		<span class="saga-line"><strong>{saga.read}/{saga.total}</strong> lus</span>
		<span class="progress"><span style:width="{(saga.read / saga.total) * 100}%"></span></span>
		<small
			>{saga.owned}/{saga.total} possédés{missing > 0
				? ` · ${missing} manquant${missing > 1 ? 's' : ''}`
				: ' · complète'}</small
		>
	</span>
	<Icon name="chev" />
</a>
