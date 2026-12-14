<script lang="ts">
	import { resolve } from '$app/paths';
	import type { FolderSummary } from '$lib/books';
	import Icon from './Icon.svelte';

	/** `href` : dossier d'un ami (sinon mon dossier) */
	let { folder, href }: { folder: FolderSummary; href?: string } = $props();
</script>

<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- href déjà résolu par l'appelant -->
<a class="folder-tile" href={href ?? resolve(`/dossiers/${folder.id}`)} style:--fc={folder.color}>
	{#if folder.imageUrl}
		<img class="folder-img" src={folder.imageUrl} alt="" loading="lazy" />
	{:else}
		<span class="folder-ico"><Icon name="f-{folder.icon}" /></span>
	{/if}
	<b>{folder.name}</b>
	<small
		>{folder.count} livre{folder.count > 1 ? 's' : ''}{#if folder.visibility === 'PRIVATE'}<Icon
				name="lock"
			/>{/if}</small
	>
</a>
