<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import { EMPTY_ENTRY, sagaSlug, type Entry, type SagaTome, type Status } from '$lib/books';
	import { postEntry } from '$lib/library.svelte';
	import { showToast } from '$lib/toast.svelte';
	import Cover from './Cover.svelte';
	import EntryFields from './EntryFields.svelte';
	import Icon from './Icon.svelte';
	import Sheet from './Sheet.svelte';
	import StatusPill from './StatusPill.svelte';

	/**
	 * « Ajouter la saga » : tomes dans l'ordre à cocher (déjà chez moi = cochés et grisés),
	 * tomes manquants pré-cochés, puis réglages communs à tous les tomes ajoutés.
	 */
	type Props = { sagaId: string | null; onclose: () => void; onadded?: () => void };
	let { sagaId, onclose, onadded }: Props = $props();

	let loading = $state(false);
	let failed = $state(false);
	let name = $state('');
	let tomes = $state<SagaTome[]>([]);
	let picked = $state<number[]>([]);
	let status = $state<Status | null>('A_LIRE');
	let owned = $state(false);
	let wishlist = $state(false);
	let folders = $state<string[]>([]);
	let busy = $state(false);

	$effect(() => {
		if (!sagaId) return;
		const id = sagaId;
		loading = true;
		failed = false;
		tomes = [];
		status = 'A_LIRE';
		owned = false;
		wishlist = false;
		folders = [];
		fetch(`/sagas/${sagaSlug(id)}/tomes`)
			.then((r) => (r.ok ? r.json() : Promise.reject()))
			.then((d: { saga: { name: string }; tomes: SagaTome[] }) => {
				if (sagaId !== id) return;
				name = d.saga.name;
				tomes = d.tomes;
				picked = d.tomes.filter((t) => t.book && !t.entry).map((t) => t.position);
			})
			.catch(() => (failed = true))
			.finally(() => (loading = false));
	});

	const addable = $derived(tomes.filter((t) => t.book && !t.entry));
	const allPicked = $derived(
		addable.length > 0 && addable.every((t) => picked.includes(t.position))
	);
	const entry = $derived<Entry>({ status, owned, wishlist, folders });

	function toggle(p: number) {
		picked = picked.includes(p) ? picked.filter((x) => x !== p) : [...picked, p];
	}

	async function add() {
		if (!sagaId || !picked.length) return;
		busy = true;
		try {
			const r = await fetch(`/sagas/${sagaSlug(sagaId)}/ajouter`, {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ positions: picked, ...entry })
			});
			if (!r.ok) throw new Error();
			const { added } = (await r.json()) as { added: string[] };
			showToast({
				title: `${added.length} livre${added.length > 1 ? 's' : ''} ajouté${added.length > 1 ? 's' : ''}`,
				sub: name,
				action: {
					label: 'Annuler',
					run: async () => {
						await Promise.all(added.map((id) => postEntry(id, EMPTY_ENTRY)));
						await invalidateAll();
						onadded?.();
					}
				}
			});
			await invalidateAll();
			onadded?.();
			onclose();
		} catch {
			showToast({
				tone: 'error',
				title: 'Échec de l’ajout',
				sub: 'Vérifie ta connexion et réessaie.'
			});
		} finally {
			busy = false;
		}
	}
</script>

<Sheet open={!!sagaId} label="Ajouter la saga" {onclose}>
	<h3 class="sheet-title">Ajouter la saga{name ? ` · ${name}` : ''}</h3>
	{#if loading}
		<p class="sheet-note searching">Recherche des tomes…</p>
		{#each [0, 1, 2] as i (i)}<div class="book-row skeleton-row">
				<span></span><span></span>
			</div>{/each}
	{:else if failed}
		<p class="sheet-note">Impossible de charger les tomes. Réessaie dans un instant.</p>
	{:else}
		<div class="tome-head">
			<span>{tomes.length} tomes</span>
			{#if addable.length}
				<button
					type="button"
					class="more-link"
					onclick={() => (picked = allPicked ? [] : addable.map((t) => t.position))}
					>{allPicked ? 'Tout décocher' : 'Tout cocher'}</button
				>
			{/if}
		</div>
		<div class="tome-list">
			{#each tomes.filter((x) => !x.extra) as t (t.position)}
				{@const can = !!t.book && !t.entry}
				<button
					type="button"
					class="tome-row"
					class:mine={!!t.entry}
					disabled={!can}
					aria-pressed={picked.includes(t.position)}
					onclick={() => toggle(t.position)}
				>
					<Icon
						name={t.entry || picked.includes(t.position) ? 'check-square' : 'square'}
						fill={!!t.entry || picked.includes(t.position)}
					/>
					{#if t.book}<Cover book={t.book} width={34} />{/if}
					<span class="tome-txt">
						<small>Tome {t.position}{t.year ? ` · ${t.year}` : ''}</small>
						<b>{t.title}</b>
						{#if !t.book}<small>Introuvable dans le catalogue</small>{/if}
					</span>
					{#if t.entry?.status}<StatusPill status={t.entry.status} small />
					{:else if t.entry}<small class="muted">Chez moi</small>{/if}
				</button>
			{/each}
		</div>
		{#if addable.length}
			<EntryFields bind:status bind:owned bind:wishlist bind:folders />
			<div style="height:16px"></div>
			<button class="btn btn-primary" type="button" disabled={busy || !picked.length} onclick={add}
				>{picked.length
					? `Ajouter ${picked.length} livre${picked.length > 1 ? 's' : ''}`
					: 'Coche au moins un tome'}</button
			>
		{:else}
			<p class="sheet-note"><Icon name="check-circle" />Tu as déjà tous les tomes disponibles.</p>
		{/if}
	{/if}
</Sheet>
