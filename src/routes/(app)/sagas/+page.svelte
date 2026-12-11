<script lang="ts">
	import { resolve } from '$app/paths';
	import { untrack } from 'svelte';
	import { navMemory } from '$lib/nav-memory.svelte';
	import { sagaSlug, type BookSummary } from '$lib/books';
	import AddSheet from '$lib/components/AddSheet.svelte';
	import Cover from '$lib/components/Cover.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import PlusButton from '$lib/components/PlusButton.svelte';
	import SagaCard from '$lib/components/SagaCard.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	/** Filtres de « Il me manque » */
	const FILTERS = [
		{ key: 'unowned', label: 'Non possédés' },
		{ key: 'wishlist', label: 'Wishlist' }
	] as const;
	const PAGE = 60;
	let tab = $state<'sagas' | 'missing'>('sagas');
	let filter = $state<(typeof FILTERS)[number]['key']>('unowned');
	let limit = $state(PAGE);
	let adding = $state<BookSummary | null>(null);

	// Contenu affiché tout de suite, remplacé si la recherche en arrière-plan trouve de nouvelles sagas
	let c = $state(untrack(() => data.content));
	$effect(() => {
		const later = data.later;
		c = untrack(() => data.content);
		later.then((fresh) => {
			if (fresh && data.later === later) c = fresh;
		});
	});
	const shown = $derived(c.missing.filter((m) => (filter === 'wishlist' ? m.wishlist : !m.owned)));

	function back(e: MouseEvent) {
		if (navMemory.inApp && history.length > 1) {
			e.preventDefault();
			history.back();
		}
	}
</script>

<svelte:head><title>Mes sagas · myBooks</title></svelte:head>

<main class="content">
	<header class="sub-head">
		<a class="ico-btn" href={resolve('/')} aria-label="Retour" onclick={back}
			><Icon name="back" /></a
		>
		<h1>Mes sagas</h1>
	</header>

	{#if !c.sagas.length}
		<div class="empty">
			<div class="big-icon"><Icon name="stack" /></div>
			<h3>Aucune saga pour l’instant</h3>
			<p>
				Quand un livre de ta bibliothèque fait partie d’une saga, elle apparaît ici avec ta
				progression. La recherche se fait petit à petit : reviens dans un moment si tu viens
				d’ajouter des livres.
			</p>
		</div>
	{:else}
		<div class="seg-tabs" role="tablist">
			<button
				type="button"
				role="tab"
				aria-selected={tab === 'sagas'}
				class:on={tab === 'sagas'}
				onclick={() => (tab = 'sagas')}>Mes sagas <small>{c.sagas.length}</small></button
			>
			<button
				type="button"
				role="tab"
				aria-selected={tab === 'missing'}
				class:on={tab === 'missing'}
				onclick={() => (tab = 'missing')}
				>Il me manque <small>{c.missing.filter((m) => !m.owned).length}</small></button
			>
		</div>

		{#if tab === 'sagas'}
			<div class="saga-list">
				{#each c.sagas as s (s.id)}
					<SagaCard saga={s} />
				{/each}
			</div>
		{:else}
			<div class="chip-row">
				{#each FILTERS as fl (fl.key)}
					<button
						type="button"
						class="select-chip"
						class:on={filter === fl.key}
						onclick={() => ((filter = fl.key), (limit = PAGE))}
						>{fl.label}
						{fl.key === 'wishlist'
							? c.missing.filter((m) => m.wishlist).length
							: c.missing.filter((m) => !m.owned).length}</button
					>
				{/each}
			</div>
			<div style="margin-top:6px">
				{#each shown.slice(0, limit) as m (m.sagaId + m.position)}
					<div class="book-row">
						<a class="book-row-link" href={resolve(`/sagas/${sagaSlug(m.sagaId)}`)}>
							{#if m.book}<Cover book={m.book} width={42} />{:else}<span class="cover-ghost"
								></span>{/if}
							<span class="book-row-txt">
								<b>{m.title}</b>
								<span
									>{m.sagaName} · tome {m.position}{#if m.wishlist}
										· <em class="gold">wishlist</em>{:else if m.have}
										· chez moi, non possédé{/if}</span
								>
							</span>
						</a>
						{#if m.book && !m.have}
							<PlusButton onclick={() => (adding = m.book)} />
						{/if}
					</div>
				{:else}
					<p class="sheet-note">
						<Icon name="check-circle" />{filter === 'wishlist'
							? 'Aucun tome de tes sagas dans ta wishlist.'
							: 'Tu possèdes tous les tomes, bravo !'}
					</p>
				{/each}
				{#if shown.length > limit}
					<button class="btn btn-ghost" type="button" onclick={() => (limit += PAGE)}
						>Afficher plus ({shown.length - limit})</button
					>
				{/if}
			</div>
		{/if}
	{/if}
</main>

<AddSheet book={adding} entry={null} onclose={() => (adding = null)} onsaved={() => {}} />
