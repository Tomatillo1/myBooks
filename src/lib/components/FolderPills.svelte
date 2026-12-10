<script lang="ts">
	import { page } from '$app/state';
	import type { FolderSummary } from '$lib/books';
	import { createFolder, nextColor } from '$lib/folders.svelte';
	import Icon from './Icon.svelte';

	/** Pastilles de mes dossiers à cocher + « Nouveau dossier » (le livre y est mis directement). */
	let { selected = $bindable([]) }: { selected: string[] } = $props();

	let created = $state<FolderSummary[]>([]);
	let adding = $state(false);
	let name = $state('');
	let busy = $state(false);
	let err = $state('');

	const folders = $derived.by(() => {
		const known = (page.data.folders ?? []) as FolderSummary[];
		return [...known, ...created.filter((c) => !known.some((k) => k.id === c.id))];
	});

	function toggle(id: string) {
		selected = selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id];
	}

	async function add() {
		const n = name.trim();
		if (!n) return;
		busy = true;
		err = '';
		try {
			const f = await createFolder({
				name: n,
				icon: 'books',
				color: nextColor(folders.length),
				visibility: 'FRIENDS'
			});
			created = [...created, f];
			selected = [...selected, f.id];
			name = '';
			adding = false;
		} catch (e) {
			err = (e as Error).message;
		} finally {
			busy = false;
		}
	}
</script>

<div class="chips-wrap">
	{#each folders as f (f.id)}
		<button
			type="button"
			class="select-chip folder-chip"
			class:on={selected.includes(f.id)}
			aria-pressed={selected.includes(f.id)}
			style:--fc={f.color}
			onclick={() => toggle(f.id)}
			><span class="folder-dot"><Icon name="f-{f.icon}" /></span>{f.name}</button
		>
	{/each}
	{#if adding}
		<form
			class="new-folder"
			onsubmit={(e) => {
				e.preventDefault();
				add();
			}}
		>
			<!-- svelte-ignore a11y_autofocus -->
			<input
				bind:value={name}
				placeholder="Nom du dossier"
				maxlength="40"
				autofocus
				enterkeyhint="done"
				aria-label="Nom du nouveau dossier"
			/>
			<button type="submit" disabled={busy || !name.trim()} aria-label="Créer le dossier"
				><Icon name="check" /></button
			>
		</form>
	{:else}
		<button type="button" class="select-chip dashed" onclick={() => (adding = true)}
			><Icon name="plus" />Nouveau dossier</button
		>
	{/if}
</div>
{#if err}<p class="inline-error">{err}</p>{/if}
