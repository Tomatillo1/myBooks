<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import type { QuoteItem } from '$lib/reading';
	import { api } from '$lib/reading.svelte';
	import { showToast } from '$lib/toast.svelte';
	import Icon from './Icon.svelte';
	import PhotoPicker from './PhotoPicker.svelte';
	import Sheet from './Sheet.svelte';

	/** Ajouter (quote = null) ou modifier une citation. */
	type Props = { open: boolean; bookId: string; quote: QuoteItem | null; onclose: () => void };
	let { open, bookId, quote, onclose }: Props = $props();

	let text = $state('');
	let page = $state<number | null>(null);
	let imageId = $state<string | null>(null);
	let imageUrl = $state<string | null>(null);
	let uploading = $state(false);
	let busy = $state(false);
	let err = $state<string | null>(null);

	$effect(() => {
		if (!open) return;
		text = quote?.text ?? '';
		page = quote?.page ?? null;
		imageId = quote?.imageId ?? null;
		imageUrl = quote?.imageUrl ?? null;
		err = null;
	});

	async function save() {
		busy = true;
		err = null;
		// Champ numérique vide = null (ou undefined selon le navigateur)
		const n = typeof page === 'number' && !Number.isNaN(page) ? page : null;
		if (n !== null && (!Number.isInteger(n) || n < 1 || n > 20000)) {
			err = 'Numéro de page invalide';
			busy = false;
			return;
		}
		try {
			const d = { text: text.trim(), page: n, imageId };
			if (quote) await api('PATCH', `/citation/${quote.id}`, d);
			else await api('POST', `/livres/${bookId}/citations`, d);
			showToast({ title: quote ? 'Citation modifiée' : 'Citation ajoutée' });
			onclose();
			await invalidateAll();
		} catch (x) {
			err = (x as Error).message;
		} finally {
			busy = false;
		}
	}

	async function remove() {
		if (!quote) return;
		busy = true;
		try {
			await api('DELETE', `/citation/${quote.id}`);
			showToast({ title: 'Citation supprimée' });
			onclose();
			await invalidateAll();
		} catch (x) {
			err = (x as Error).message;
		} finally {
			busy = false;
		}
	}
</script>

<Sheet {open} label={quote ? 'Modifier la citation' : 'Nouvelle citation'} {onclose}>
	<h3 class="sheet-title">{quote ? 'Modifier la citation' : 'Nouvelle citation'}</h3>
	<div class="label-row">Citation</div>
	<textarea
		class="text-area quote-input"
		bind:value={text}
		rows={5}
		maxlength={2000}
		placeholder="« Il était une fois… » (ou photographie la page)"
	></textarea>
	<div class="label-row">Photo de la page <span>· facultatif</span></div>
	{#if imageUrl}
		<div class="quote-photo-edit">
			<img src={imageUrl} alt="Page photographiée" />
			<button
				type="button"
				class="btn-text danger"
				onclick={() => {
					imageId = null;
					imageUrl = null;
				}}>Retirer la photo</button
			>
		</div>
	{:else}
		<PhotoPicker
			kind="QUOTE"
			cameraLabel="Photographier la page"
			bind:busy={uploading}
			onuploaded={(img) => {
				imageId = img.id;
				imageUrl = img.url;
			}}
		/>
	{/if}
	<div class="label-row">Page <span>· facultatif</span></div>
	<input
		class="date-input page-input"
		type="number"
		inputmode="numeric"
		min="1"
		max="20000"
		bind:value={page}
		placeholder="123"
	/>
	{#if err}<p class="inline-error" role="alert">{err}</p>{/if}
	<div style="height:16px"></div>
	<button
		class="btn btn-primary"
		type="button"
		disabled={busy || uploading || (!text.trim() && !imageId)}
		onclick={save}>Enregistrer</button
	>
	{#if quote}
		<button class="btn btn-link danger" type="button" disabled={busy} onclick={remove}
			><Icon name="trash" />Supprimer la citation</button
		>
	{/if}
</Sheet>
