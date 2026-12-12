<script lang="ts">
	import { resolve } from '$app/paths';
	import type { BookSagaInfo } from '$lib/books';
	import { showToast } from '$lib/toast.svelte';
	import Icon from './Icon.svelte';
	import Sheet from './Sheet.svelte';

	/** Ranger un livre dans une saga (existante ou nouvelle), ou dans aucune — pour moi seul. */
	type Props = {
		open: boolean;
		bookId: string;
		current: BookSagaInfo | null;
		onclose: () => void;
		onsaved: (saga: BookSagaInfo | null) => void;
	};
	let { open, bookId, current, onclose, onsaved }: Props = $props();

	let choices = $state<{ id: string; name: string; total: number }[] | null>(null);
	let sel = $state('');
	let newName = $state('');
	let newTotal = $state<number | null>(null);
	let position = $state<number | null>(null);
	let busy = $state(false);
	let err = $state<string | null>(null);

	$effect(() => {
		if (!open) return;
		sel = current?.id ?? '';
		position = current?.position ?? null;
		newName = '';
		newTotal = null;
		err = null;
		choices = null;
		fetch(resolve(`/livres/${bookId}/saga`))
			.then((r) => (r.ok ? r.json() : { choices: [] }))
			.then((d) => (choices = d.choices));
	});

	// Saga choisie : le n° suivant proposé si le livre n'en a pas encore
	const picked = $derived(choices?.find((c) => c.id === sel) ?? null);

	async function save(e: SubmitEvent) {
		e.preventDefault();
		err = null;
		const none = sel === '';
		if (sel === 'new' && !newName.trim()) return (err = 'Donne un nom à la saga');
		if (!none && !(Number(position) >= 1)) return (err = 'Indique le numéro du tome');
		busy = true;
		try {
			const r = await fetch(resolve(`/livres/${bookId}/saga`), {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					sagaId: none || sel === 'new' ? null : sel,
					name: sel === 'new' ? newName.trim() : null,
					total: sel === 'new' && newTotal ? Number(newTotal) : null,
					position: none ? null : Number(position)
				})
			});
			const d = await r.json().catch(() => null);
			if (!r.ok) throw new Error(d?.message ?? 'Erreur, réessaie');
			showToast({
				title: d.saga ? 'Saga enregistrée' : 'Retiré de la saga',
				sub: d.saga ? `${d.saga.name} · tome ${d.saga.position}` : undefined
			});
			onsaved(d.saga);
			onclose();
		} catch (x) {
			err = (x as Error).message;
		} finally {
			busy = false;
		}
	}
</script>

<Sheet {open} label="Saga du livre" {onclose}>
	<form onsubmit={save}>
		<label class="form-row">
			<span>Saga</span>
			<select class="form-input" bind:value={sel} disabled={!choices}>
				<option value="">Aucune saga</option>
				{#if current && !choices?.some((c) => c.id === current.id)}
					<option value={current.id}>{current.name}</option>
				{/if}
				{#each choices ?? [] as c (c.id)}<option value={c.id}>{c.name}</option>{/each}
				<option value="new">Nouvelle saga…</option>
			</select>
		</label>
		{#if sel === 'new'}
			<label class="form-row">
				<span>Nom de la nouvelle saga</span>
				<input class="form-input" bind:value={newName} maxlength={120} autocomplete="off" />
			</label>
			<label class="form-row">
				<span>Nombre de tomes <small>· facultatif</small></span>
				<input
					class="form-input"
					type="number"
					inputmode="numeric"
					min="1"
					max="500"
					bind:value={newTotal}
				/>
			</label>
		{/if}
		{#if sel}
			<label class="form-row">
				<span
					>Tome n°{#if picked}<small> · sur {picked.total}</small>{/if}</span
				>
				<input
					class="form-input"
					type="number"
					inputmode="numeric"
					min="1"
					max="500"
					bind:value={position}
				/>
			</label>
		{/if}
		<p class="sheet-note">
			<Icon name="lock" />Ce changement ne s’applique qu’à ta bibliothèque, pas à celle de tes amis.
		</p>
		{#if err}<p class="inline-error">{err}</p>{/if}
		<button class="btn btn-primary" type="submit" disabled={busy || !choices}>Enregistrer</button>
	</form>
</Sheet>
