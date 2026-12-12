<script lang="ts">
	import { resolve } from '$app/paths';
	import { navMemory } from '$lib/nav-memory.svelte';
	import type { BookSummary } from '$lib/books';
	import AddSheet from '$lib/components/AddSheet.svelte';
	import Cover from '$lib/components/Cover.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import PlusButton from '$lib/components/PlusButton.svelte';
	import SagaEditSheet from '$lib/components/SagaEditSheet.svelte';
	import SagaSheet from '$lib/components/SagaSheet.svelte';
	import StatusPill from '$lib/components/StatusPill.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	let adding = $state<BookSummary | null>(null);
	let sagaOpen = $state<string | null>(null);
	let editing = $state(false);

	// Un seul compte par n° de tome (un 2e livre au même n° ne compte pas double)
	const main = $derived(data.tomes.filter((t) => !t.extra));
	const wished = $derived(main.filter((t) => t.entry?.wishlist).length);
	const read = $derived(main.filter((t) => t.entry?.status === 'LU').length);
	const owned = $derived(main.filter((t) => t.entry?.owned).length);
	const missing = $derived(main.filter((t) => !t.entry && t.book).length);

	function back(e: MouseEvent) {
		if (navMemory.inApp && history.length > 1) {
			e.preventDefault();
			history.back();
		}
	}
</script>

<svelte:head><title>{data.saga.name} · myBooks</title></svelte:head>

<main class="content">
	<header class="sub-head">
		<a class="ico-btn" href={resolve('/sagas')} aria-label="Retour" onclick={back}
			><Icon name="back" /></a
		>
		<h1>{data.saga.name}</h1>
		{#if data.user.sagaEdit}<button
				class="ico-btn head-edit"
				type="button"
				aria-label="Modifier la saga"
				onclick={() => (editing = true)}><Icon name="edit" /></button
			>{/if}
	</header>
	{#if data.saga.author}<p class="saga-author">{data.saga.author}</p>{/if}

	<div class="saga-stats">
		<div><b>{read}/{data.saga.total}</b><span>lus</span></div>
		<div><b>{owned}/{data.saga.total}</b><span>possédés</span></div>
		<div><b>{wished}/{data.saga.total}</b><span>wishlist</span></div>
	</div>
	<span class="progress big"><span style:width="{(read / data.saga.total) * 100}%"></span></span>

	{#if missing}
		<button
			class="btn btn-secondary"
			type="button"
			style="margin-top:16px"
			onclick={() => (sagaOpen = data.saga.id)}
			><Icon name="stack" />Ajouter les tomes manquants · {missing}</button
		>
	{/if}

	<div style="margin-top:10px">
		{#each data.tomes as t (`${t.position}-${t.book?.id ?? ''}`)}
			<div class="book-row" class:ghost={!t.entry}>
				{#if t.book}
					<a class="book-row-link" href={resolve(`/livres/${t.book.id}`)}>
						<Cover book={t.book} width={50} />
						<span class="book-row-txt">
							<small class="tome-num"
								>Tome {t.position}{t.extra ? ' · même n° qu’un autre livre' : ''}</small
							>
							<b>{t.title}</b>
							<span>{t.year ?? ''}</span>
						</span>
					</a>
				{:else}
					<span class="book-row-link">
						<span class="cover-ghost"></span>
						<span class="book-row-txt">
							<small class="tome-num">Tome {t.position}</small>
							<b>{t.title}</b>
							<span
								>{data.saga.known
									? 'Introuvable dans le catalogue'
									: 'Pas encore dans ta bibliothèque'}</span
							>
						</span>
					</span>
				{/if}
				{#if t.entry?.status}<StatusPill status={t.entry.status} small />
				{:else if t.entry}<small class="muted">Chez moi</small>
				{:else if t.book}<PlusButton onclick={() => (adding = t.book)} />{/if}
			</div>
		{/each}
	</div>
	{#if data.saga.known}
		<p class="sheet-note"><Icon name="external" />Liste des tomes : Wikidata.</p>
	{/if}
	{#if data.saga.custom && data.user.sagaEdit}
		<p class="sheet-note"><Icon name="edit" />Tu as modifié cette saga.</p>
	{/if}
</main>

<AddSheet book={adding} entry={null} onclose={() => (adding = null)} onsaved={() => {}} />
<SagaSheet sagaId={sagaOpen} onclose={() => (sagaOpen = null)} />
<SagaEditSheet
	open={editing}
	saga={data.saga}
	books={data.books}
	others={data.others}
	onclose={() => (editing = false)}
/>
