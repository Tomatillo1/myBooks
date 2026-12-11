<script lang="ts">
	import { resolve } from '$app/paths';
	import { navMemory } from '$lib/nav-memory.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	let q = $state('');
	let book = $state<string | null>(null);

	const norm = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
	const books = $derived.by(() => {
		const seen: Record<string, { id: string; title: string; count: number }> = {};
		for (const x of data.quotes) {
			seen[x.book.id] ??= { id: x.book.id, title: x.book.title, count: 0 };
			seen[x.book.id].count++;
		}
		return Object.values(seen).sort((a, b) => a.title.localeCompare(b.title, 'fr'));
	});
	const shown = $derived(
		data.quotes.filter(
			(x) =>
				(!book || x.book.id === book) &&
				(!q.trim() ||
					norm(`${x.text} ${x.book.title} ${x.book.authors.join(' ')}`).includes(norm(q.trim())))
		)
	);

	function back(e: MouseEvent) {
		if (navMemory.inApp && history.length > 1) {
			e.preventDefault();
			history.back();
		}
	}
</script>

<svelte:head><title>Mes citations · myBooks</title></svelte:head>

<main class="content">
	<header class="sub-head">
		<a class="ico-btn" href={resolve('/profil')} aria-label="Retour" onclick={back}
			><Icon name="back" /></a
		>
		<h1>Mes citations</h1>
	</header>

	{#if !data.quotes.length}
		<div class="empty">
			<div class="big-icon"><Icon name="quotes" /></div>
			<h3>Aucune citation pour l’instant</h3>
			<p>Sur la fiche d’un livre, section « Mes citations », touche « Ajouter ».</p>
		</div>
	{:else}
		<form class="search" role="search" onsubmit={(e) => e.preventDefault()}>
			<Icon name="search" />
			<input type="search" placeholder="Chercher dans mes citations" bind:value={q} />
		</form>
		{#if books.length > 1}
			<div class="chip-row" style="margin-top:10px">
				<button type="button" class="select-chip" class:on={!book} onclick={() => (book = null)}
					>Tous les livres</button
				>
				{#each books as b (b.id)}
					<button
						type="button"
						class="select-chip"
						class:on={book === b.id}
						onclick={() => (book = book === b.id ? null : b.id)}>{b.title} · {b.count}</button
					>
				{/each}
			</div>
		{/if}
		<p class="list-count">{shown.length} citation{shown.length > 1 ? 's' : ''}</p>
		{#each shown as x (x.id)}
			<a class="quote-card" href={resolve(`/livres/${x.book.id}`)}>
				{#if x.text}<p>« {x.text} »</p>{/if}
				{#if x.imageUrl}<img
						class="quote-thumb"
						src={x.imageUrl}
						alt="Page photographiée"
						loading="lazy"
					/>{/if}
				<small
					>{x.book.title}{x.book.authors[0] ? ` · ${x.book.authors[0]}` : ''}{x.page
						? ` · page ${x.page}`
						: ''}</small
				>
			</a>
		{:else}
			<p class="empty-line">Aucune citation ne correspond.</p>
		{/each}
	{/if}
</main>
