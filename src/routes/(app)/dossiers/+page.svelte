<script lang="ts">
	import { navMemory } from '$lib/nav-memory.svelte';
	import { resolve } from '$app/paths';
	import FolderSheet from '$lib/components/FolderSheet.svelte';
	import FolderTile from '$lib/components/FolderTile.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	let creating = $state(false);

	function back(e: MouseEvent) {
		if (navMemory.inApp && history.length > 1) {
			e.preventDefault();
			history.back();
		}
	}
</script>

<svelte:head><title>Mes dossiers · myBooks</title></svelte:head>

<main class="content">
	<header class="sub-head">
		<a class="ico-btn" href={resolve('/')} aria-label="Retour" onclick={back}
			><Icon name="back" /></a
		>
		<h1>Mes dossiers</h1>
	</header>
	<div class="folder-grid">
		{#each data.folders as f (f.id)}
			<FolderTile folder={f} />
		{/each}
		<button type="button" class="folder-tile new" onclick={() => (creating = true)}>
			<span class="folder-ico"><Icon name="plus" /></span>
			<b>Nouveau</b>
			<small>dossier</small>
		</button>
	</div>
</main>

<FolderSheet open={creating} onclose={() => (creating = false)} />
