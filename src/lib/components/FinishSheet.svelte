<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import type { Visibility } from '$lib/books';
	import { todayParis } from '$lib/reading';
	import { api, finishing } from '$lib/reading.svelte';
	import { showToast } from '$lib/toast.svelte';
	import Cover from './Cover.svelte';
	import ReviewFields from './ReviewFields.svelte';
	import Sheet from './Sheet.svelte';

	/** Feuille « J'ai fini » : s'ouvre après un passage en « Lu », depuis n'importe quelle page. */
	let date = $state(todayParis());
	/** « Je ne sais plus » : lu sans date (ne compte pas dans le défi) */
	let undated = $state(false);
	let rating = $state<number | null>(null);
	let text = $state('');
	let visibility = $state<Visibility>('FRIENDS');
	let busy = $state(false);
	let err = $state<string | null>(null);

	const book = $derived(finishing.book);

	$effect(() => {
		if (!book) return;
		date = todayParis();
		undated = false;
		rating = null;
		text = '';
		visibility = 'FRIENDS';
		err = null;
	});

	const close = () => (finishing.book = null);

	async function save() {
		if (!book) return;
		busy = true;
		err = null;
		try {
			await api('POST', `/livres/${book.id}/fini`, {
				finishedAt: undated ? null : date,
				rating,
				text: text.trim() || null,
				visibility
			});
			showToast({ title: 'Lecture enregistrée', sub: book.title });
			close();
			await invalidateAll();
		} catch (x) {
			err = (x as Error).message;
		} finally {
			busy = false;
		}
	}
</script>

<Sheet open={!!book} label="J’ai fini ce livre" onclose={close}>
	{#if book}
		<div class="finish-hero">
			<div class="finish-cover"><Cover {book} width={84} /></div>
			<span class="finish-shelf"></span>
			<h3>Bravo, un livre de plus !</h3>
			<p>{book.title}</p>
		</div>

		<div class="label-row">Fini le</div>
		<input
			class="date-input"
			type="date"
			bind:value={date}
			max={todayParis()}
			required
			disabled={undated}
		/>
		<label class="undated-toggle">
			<input type="checkbox" bind:checked={undated} />
			Je ne sais plus (pas de date, ne compte pas dans le défi)
		</label>

		<ReviewFields
			bind:rating
			bind:text
			bind:visibility
			rows={3}
			placeholder="Un mot sur ce livre ?"
		/>

		{#if err}<p class="inline-error" role="alert">{err}</p>{/if}
		<div style="height:16px"></div>
		<button
			class="btn btn-primary"
			type="button"
			disabled={busy || (!undated && !date)}
			onclick={save}>Enregistrer</button
		>
		<button class="btn btn-link" type="button" disabled={busy} onclick={close}>Plus tard</button>
	{/if}
</Sheet>
