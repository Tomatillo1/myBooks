<script lang="ts">
	import { resolve } from '$app/paths';
	import { VIEWS } from '$lib/books';
	import BookList from '$lib/components/BookList.svelte';
	import Topbar from '$lib/components/Topbar.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const view = $derived(VIEWS.find((v) => v.slug === data.filters.view && v.slug !== 'tous'));
	const title = $derived(
		data.folder
			? data.folder.name
			: view
				? `${view.label} · ${data.person.username}`
				: data.person.username
	);
</script>

<svelte:head><title>{title} · myBooks</title></svelte:head>

<main class="content">
	<Topbar {title} back={resolve(`/u/${data.person.username}`)} />
	{#if data.folder}<p class="friend-sub">Dossier de {data.person.username}</p>{/if}
	<BookList
		items={data.items}
		filters={data.filters}
		facets={data.facets}
		inFolder
		readonly
		placeholder="Chercher dans la bibliothèque de {data.person.username}"
	/>
</main>
