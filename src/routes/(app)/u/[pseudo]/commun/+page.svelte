<script lang="ts">
	import { resolve } from '$app/paths';
	import type { Status } from '$lib/books';
	import { formatBooks } from '$lib/domain';
	import { formatRating } from '$lib/reading';
	import Cover from '$lib/components/Cover.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import StatusPill from '$lib/components/StatusPill.svelte';
	import Topbar from '$lib/components/Topbar.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	let q = $state('');
	const shown = $derived(
		q.trim()
			? data.books.filter((c) =>
					`${c.book.title} ${c.book.authors.join(' ')}`
						.toLowerCase()
						.includes(q.trim().toLowerCase())
				)
			: data.books
	);
</script>

<svelte:head><title>En commun avec {data.person.username} · myBooks</title></svelte:head>

{#snippet side(label: string, s: { status: Status | null; rating: number | null })}
	<span class="common-side">
		<small>{label}</small>
		{#if s.rating}<b class="common-rating"><Icon name="star" fill />{formatRating(s.rating)}</b
			>{:else if s.status}<StatusPill status={s.status} small />{:else}<small>–</small>{/if}
	</span>
{/snippet}

<main class="content">
	<Topbar title="En commun" back={resolve(`/u/${data.person.username}`)} />
	<p class="friend-sub">
		{formatBooks(data.books.length)} que vous avez tous les deux, toi et {data.person.username}
	</p>
	{#if data.books.length > 8}
		<form class="search" role="search" onsubmit={(e) => e.preventDefault()}>
			<Icon name="search" />
			<input type="search" placeholder="Titre, auteur" bind:value={q} />
		</form>
	{/if}
	{#each shown as c (c.book.id)}
		<a class="common-row" href={resolve(`/livres/${c.book.id}`)}>
			<Cover book={c.book} width={46} />
			<span class="common-txt">
				<b>{c.book.title}</b>
				<small>{c.book.authors[0] ?? ''}</small>
			</span>
			<span class="common-notes">
				{@render side('Toi', c.mine)}
				{@render side(data.person.username, c.theirs)}
			</span>
		</a>
	{:else}
		<p class="empty-line">
			{data.books.length ? 'Aucun livre ne correspond.' : 'Aucun livre en commun pour l’instant.'}
		</p>
	{/each}
</main>
