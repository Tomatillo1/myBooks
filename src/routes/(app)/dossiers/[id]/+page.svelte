<script lang="ts">
	import { goto, invalidateAll } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { navMemory } from '$lib/nav-memory.svelte';
	import type { FolderIcon } from '$lib/books';
	import { deleteFolder, updateFolder } from '$lib/folders.svelte';
	import { showToast } from '$lib/toast.svelte';
	import BookList from '$lib/components/BookList.svelte';
	import FolderSheet from '$lib/components/FolderSheet.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import Sheet from '$lib/components/Sheet.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	let menu = $state(false);
	let editing = $state(false);
	let confirmDelete = $state(false);
	let busy = $state(false);

	const f = $derived(data.folder);

	function back(e: MouseEvent) {
		if (navMemory.inApp && history.length > 1) {
			e.preventDefault();
			history.back();
		}
	}

	async function toggleVisibility() {
		menu = false;
		const visibility = f.visibility === 'PRIVATE' ? 'FRIENDS' : 'PRIVATE';
		await updateFolder(f.id, {
			name: f.name,
			icon: f.icon as FolderIcon,
			color: f.color,
			visibility
		});
		showToast({
			title: visibility === 'PRIVATE' ? 'Dossier privé' : 'Visible par mes amis',
			sub: f.name
		});
		await invalidateAll();
	}

	async function remove() {
		busy = true;
		try {
			await deleteFolder(f.id);
			showToast({ title: 'Dossier supprimé', sub: f.name });
			await goto(resolve('/'), { invalidateAll: true });
		} catch {
			showToast({
				tone: 'error',
				title: 'Échec de la suppression',
				sub: 'Réessaie dans un instant.'
			});
		} finally {
			busy = false;
			confirmDelete = false;
		}
	}
</script>

<svelte:head><title>{f.name} · myBooks</title></svelte:head>

<main class="content">
	<div class="folder-banner" style:--fc={f.color}>
		<div class="fiche-top">
			<a class="glass-btn" href={resolve('/')} aria-label="Retour" onclick={back}
				><Icon name="back" /></a
			>
			<button
				class="glass-btn"
				type="button"
				aria-label="Plus d’actions"
				onclick={() => (menu = true)}><Icon name="dots" /></button
			>
		</div>
		{#if f.imageUrl}
			<img class="folder-img big" src={f.imageUrl} alt="" />
		{:else}
			<span class="folder-ico big"><Icon name="f-{f.icon}" /></span>
		{/if}
		<h1>{f.name}</h1>
		<p>
			{f.count} livre{f.count > 1 ? 's' : ''} ·
			<span class="vis"
				><Icon name={f.visibility === 'PRIVATE' ? 'lock' : 'users'} />{f.visibility === 'PRIVATE'
					? 'Privé'
					: 'Visible par mes amis'}</span
			>
		</p>
		<a class="btn btn-secondary add-books" href={resolve('/explorer')}
			><Icon name="plus" />Ajouter des livres</a
		>
	</div>

	<BookList
		items={data.items}
		filters={data.filters}
		facets={data.facets}
		inFolder
		placeholder="Chercher dans {f.name}"
	/>
</main>

<Sheet open={menu} label="Actions du dossier" onclose={() => (menu = false)}>
	<div class="option-list">
		<button
			data-net
			type="button"
			onclick={() => {
				menu = false;
				editing = true;
			}}><span>Modifier</span><Icon name="edit" /></button
		>
		<button data-net type="button" onclick={toggleVisibility}
			><span>{f.visibility === 'PRIVATE' ? 'Rendre visible par mes amis' : 'Rendre privé'}</span
			><Icon name={f.visibility === 'PRIVATE' ? 'users' : 'lock'} /></button
		>
		<button
			data-net
			type="button"
			style="color:var(--danger)"
			onclick={() => {
				menu = false;
				confirmDelete = true;
			}}><span>Supprimer le dossier</span><Icon name="trash" /></button
		>
	</div>
</Sheet>

<FolderSheet open={editing} folder={f} onclose={() => (editing = false)} />

<Sheet
	open={confirmDelete}
	label="Supprimer ce dossier ?"
	onclose={() => (confirmDelete = false)}
	confirm
>
	<div class="big-icon danger"><Icon name="trash" /></div>
	<h3>Supprimer « {f.name} » ?</h3>
	<p>
		Les livres restent dans ta bibliothèque, ils sont seulement retirés du dossier (sauf ceux qui
		n’avaient ni statut, ni Possédé, ni Wishlist).
	</p>
	<div class="sheet-actions">
		<button class="btn btn-ghost" type="button" onclick={() => (confirmDelete = false)}
			>Annuler</button
		>
		<button class="btn btn-danger" type="button" disabled={busy} onclick={remove}>Supprimer</button>
	</div>
</Sheet>
