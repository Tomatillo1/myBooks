<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import {
		FOLDER_COLORS,
		FOLDER_ICONS,
		type FolderIcon,
		type FolderSummary,
		type Visibility
	} from '$lib/books';
	import { createFolder, nextColor, updateFolder } from '$lib/folders.svelte';
	import { showToast } from '$lib/toast.svelte';
	import Field from './Field.svelte';
	import Icon from './Icon.svelte';
	import PhotoPicker from './PhotoPicker.svelte';
	import Sheet from './Sheet.svelte';

	/** Créer ou modifier un dossier : titre, icône, couleur, visibilité. */
	type Props = {
		open: boolean;
		folder?: FolderSummary | null;
		onclose: () => void;
		oncreated?: (f: FolderSummary) => void;
	};
	let { open, folder = null, onclose, oncreated }: Props = $props();

	let name = $state('');
	let icon = $state<FolderIcon>('books');
	let color = $state<string>(FOLDER_COLORS[0]);
	let visibility = $state<Visibility>('FRIENDS');
	let imageId = $state<string | null>(null);
	let imageUrl = $state<string | null>(null);
	let uploading = $state(false);
	let busy = $state(false);
	let err = $state<string | null>(null);

	$effect(() => {
		if (!open) return;
		name = folder?.name ?? '';
		icon = (folder?.icon as FolderIcon) ?? 'books';
		color = folder?.color ?? nextColor(Math.floor(Math.random() * FOLDER_COLORS.length));
		visibility = folder?.visibility ?? 'FRIENDS';
		imageId = folder?.imageId ?? null;
		imageUrl = folder?.imageUrl ?? null;
		err = null;
	});

	async function save(e: SubmitEvent) {
		e.preventDefault();
		if (!name.trim()) {
			err = 'Donne un nom au dossier';
			return;
		}
		busy = true;
		try {
			const d = { name: name.trim(), icon, color, visibility, imageId };
			if (folder) {
				await updateFolder(folder.id, d);
				showToast({ title: 'Dossier modifié', sub: d.name });
			} else {
				const f = await createFolder(d);
				showToast({ title: 'Dossier créé', sub: d.name });
				oncreated?.(f);
			}
			await invalidateAll();
			onclose();
		} catch (x) {
			err = (x as Error).message;
		} finally {
			busy = false;
		}
	}
</script>

<Sheet {open} label={folder ? 'Modifier le dossier' : 'Nouveau dossier'} {onclose}>
	<form onsubmit={save}>
		<div class="folder-preview" style:--fc={color}>
			{#if imageUrl}
				<img class="folder-img" src={imageUrl} alt="" />
			{:else}
				<span class="folder-ico"><Icon name="f-{icon}" /></span>
			{/if}
			<b>{name.trim() || (folder ? folder.name : 'Nouveau dossier')}</b>
		</div>
		<Field label="Nom" name="name" icon="folder" bind:value={name} maxlength={40} error={err} />

		<div class="label-row">Couleur</div>
		<div class="swatches">
			{#each FOLDER_COLORS as c (c)}
				<button
					type="button"
					class="swatch"
					class:on={color === c}
					style:background={c}
					aria-label="Couleur {c}"
					aria-pressed={color === c}
					onclick={() => (color = c)}
				></button>
			{/each}
		</div>

		<div class="label-row">Image <span>· facultatif, remplace l’icône</span></div>
		{#if imageUrl}
			<button
				type="button"
				class="btn-text danger"
				onclick={() => {
					imageId = null;
					imageUrl = null;
				}}>Retirer l’image</button
			>
		{:else}
			<PhotoPicker
				kind="FOLDER"
				bind:busy={uploading}
				onuploaded={(img) => {
					imageId = img.id;
					imageUrl = img.url;
				}}
			/>
		{/if}

		<div class="label-row">Icône</div>
		<div class="icon-grid">
			{#each FOLDER_ICONS as i (i)}
				<button
					type="button"
					class:on={icon === i}
					aria-label="Icône {i}"
					aria-pressed={icon === i}
					onclick={() => (icon = i)}><Icon name="f-{i}" /></button
				>
			{/each}
		</div>

		<div class="label-row">Visibilité</div>
		<div class="toggle-row">
			<button
				type="button"
				class="toggle-tile"
				class:on={visibility === 'FRIENDS'}
				onclick={() => (visibility = 'FRIENDS')}><Icon name="users" />Mes amis</button
			>
			<button
				type="button"
				class="toggle-tile"
				class:on={visibility === 'PRIVATE'}
				onclick={() => (visibility = 'PRIVATE')}><Icon name="lock" />Privé</button
			>
		</div>
		<p class="sheet-note">
			{visibility === 'FRIENDS'
				? 'Tes amis pourront voir ce dossier (étape 6).'
				: 'Personne d’autre que toi ne verra ce dossier.'}
		</p>
		<button class="btn btn-primary" type="submit" disabled={busy || uploading}
			>{folder ? 'Enregistrer' : 'Créer le dossier'}</button
		>
	</form>
</Sheet>
