<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import { todayParis, type ReadingItem } from '$lib/reading';
	import { api } from '$lib/reading.svelte';
	import { showToast } from '$lib/toast.svelte';
	import Icon from './Icon.svelte';
	import Sheet from './Sheet.svelte';

	/** « + Nouvelle lecture » (reading = null) ou modification des dates d'une lecture. */
	type Props = {
		open: boolean;
		bookId: string;
		reading: ReadingItem | null;
		onclose: () => void;
	};
	let { open, bookId, reading, onclose }: Props = $props();

	let start = $state('');
	let end = $state('');
	let busy = $state(false);
	let err = $state<string | null>(null);

	$effect(() => {
		if (!open) return;
		start = reading ? (reading.startedAt ?? '') : todayParis();
		end = reading?.finishedAt ?? '';
		err = null;
	});

	async function save() {
		busy = true;
		err = null;
		try {
			const d = { startedAt: start || null, finishedAt: end || null };
			if (reading) await api('PATCH', `/lecture/${reading.id}`, d);
			else await api('POST', `/livres/${bookId}/lecture`, d);
			showToast({
				title: reading ? 'Lecture modifiée' : end ? 'Lecture ajoutée' : 'Bonne lecture !',
				sub: reading || end ? undefined : 'Le livre passe « En cours ».'
			});
			onclose();
			await invalidateAll();
		} catch (x) {
			err = (x as Error).message;
		} finally {
			busy = false;
		}
	}

	async function remove() {
		if (!reading) return;
		busy = true;
		try {
			await api('DELETE', `/lecture/${reading.id}`);
			showToast({ title: 'Lecture supprimée' });
			onclose();
			await invalidateAll();
		} catch (x) {
			err = (x as Error).message;
		} finally {
			busy = false;
		}
	}
</script>

<Sheet {open} label={reading ? 'Modifier la lecture' : 'Nouvelle lecture'} {onclose}>
	<h3 class="sheet-title">{reading ? 'Modifier la lecture' : 'Nouvelle lecture'}</h3>
	<div class="date-pair">
		<label>
			<span>Début</span>
			<input class="date-input" type="date" bind:value={start} max={end || todayParis()} />
		</label>
		<label>
			<span>Fin <small>· facultatif</small></span>
			<input class="date-input" type="date" bind:value={end} min={start} max={todayParis()} />
		</label>
	</div>
	{#if !reading}
		<p class="sheet-note">
			<Icon name="book-open" />Sans date de fin, le livre passe « En cours ». Avec, la lecture
			compte dans tes statistiques.
		</p>
	{/if}
	{#if err}<p class="inline-error" role="alert">{err}</p>{/if}
	<div style="height:16px"></div>
	<button class="btn btn-primary" type="button" disabled={busy || (!start && !end)} onclick={save}
		>Enregistrer</button
	>
	{#if reading}
		<button class="btn btn-link danger" type="button" disabled={busy} onclick={remove}
			><Icon name="trash" />Supprimer cette lecture</button
		>
	{/if}
</Sheet>
