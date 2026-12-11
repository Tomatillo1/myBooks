<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import type { Visibility } from '$lib/books';
	import type { ReviewItem } from '$lib/reading';
	import { api } from '$lib/reading.svelte';
	import { showToast } from '$lib/toast.svelte';
	import Icon from './Icon.svelte';
	import ReviewFields from './ReviewFields.svelte';
	import Sheet from './Sheet.svelte';

	/** Écrire / modifier ma note et mon avis sur un livre. */
	type Props = { open: boolean; bookId: string; review: ReviewItem | null; onclose: () => void };
	let { open, bookId, review, onclose }: Props = $props();

	let rating = $state<number | null>(null);
	let text = $state('');
	let visibility = $state<Visibility>('FRIENDS');
	let busy = $state(false);
	let err = $state<string | null>(null);

	$effect(() => {
		if (!open) return;
		rating = review?.rating ?? null;
		text = review?.text ?? '';
		visibility = review?.visibility ?? 'FRIENDS';
		err = null;
	});

	async function save(empty = false) {
		busy = true;
		err = null;
		try {
			await api(
				'PUT',
				`/livres/${bookId}/avis`,
				empty
					? { rating: null, text: null, visibility }
					: { rating, text: text.trim() || null, visibility }
			);
			showToast({ title: empty ? 'Avis supprimé' : 'Avis enregistré' });
			onclose();
			await invalidateAll();
		} catch (x) {
			err = (x as Error).message;
		} finally {
			busy = false;
		}
	}
</script>

<Sheet {open} label="Mon avis" {onclose}>
	<h3 class="sheet-title">Mon avis</h3>
	<ReviewFields bind:rating bind:text bind:visibility />
	{#if err}<p class="inline-error" role="alert">{err}</p>{/if}
	<div style="height:16px"></div>
	<button
		class="btn btn-primary"
		type="button"
		disabled={busy || (!rating && !text.trim() && !review)}
		onclick={() => save()}>Enregistrer</button
	>
	{#if review}
		<button class="btn btn-link danger" type="button" disabled={busy} onclick={() => save(true)}
			><Icon name="trash" />Supprimer ma note et mon avis</button
		>
	{/if}
</Sheet>
