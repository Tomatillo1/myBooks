<script lang="ts">
	import { resolve } from '$app/paths';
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
		{ key: 'absent', label: 'Pas chez moi' },
		{ key: 'unread', label: 'Non lus' },
		{ key: 'unowned', label: 'Non possédés' }
	] as const;
	let filter = $state<(typeof FILTERS)[number]['key']>('absent');
	let adding = $state<BookSummary | null>(null);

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

	{#await data.content}
		<p class="sheet-note searching">Recherche de tes sagas…</p>
		<div class="saga-card skeleton"></div>
		<div class="saga-card skeleton"></div>
	{:then c}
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
			{@const shown = c.missing.filter((m) =>
				filter === 'absent' ? !m.have : filter === 'unread' ? !m.read : !m.owned
			)}
			<div class="section-head">
				<h2>Il me manque</h2>
				<span class="count">{shown.length}</span>
			</div>
			<div class="chip-row">
				{#each FILTERS as fl (fl.key)}
					<button
						type="button"
						class="select-chip"
						class:on={filter === fl.key}
						onclick={() => (filter = fl.key)}>{fl.label}</button
					>
				{/each}
			</div>
			<div style="margin-top:6px">
				{#each shown.slice(0, 60) as m (m.sagaId + m.position)}
					<div class="book-row">
						<a class="book-row-link" href={resolve(`/sagas/${sagaSlug(m.sagaId)}`)}>
							{#if m.book}<Cover book={m.book} width={42} />{:else}<span class="cover-ghost"
								></span>{/if}
							<span class="book-row-txt">
								<b>{m.title}</b>
								<span>{m.sagaName} · tome {m.position}</span>
							</span>
						</a>
						{#if m.book && !m.have}
							<PlusButton onclick={() => (adding = m.book)} />
						{/if}
					</div>
				{:else}
					<p class="sheet-note"><Icon name="check-circle" />Rien ne manque ici, bravo !</p>
				{/each}
			</div>

			<div class="section-head">
				<h2>Toutes mes sagas</h2>
				<span class="count">{c.sagas.length}</span>
			</div>
			<div class="saga-list">
				{#each c.sagas as s (s.id)}
					<SagaCard saga={s} />
				{/each}
			</div>
		{/if}
	{:catch}
		<p class="sheet-note">Impossible de charger tes sagas. Réessaie dans un instant.</p>
	{/await}
</main>

<AddSheet book={adding} entry={null} onclose={() => (adding = null)} onsaved={() => {}} />
