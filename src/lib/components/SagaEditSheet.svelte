<script lang="ts">
	import { goto, invalidateAll } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { sagaSlug } from '$lib/books';
	import { showToast } from '$lib/toast.svelte';
	import ConfirmSheet from './ConfirmSheet.svelte';
	import Cover from './Cover.svelte';
	import Icon from './Icon.svelte';
	import Sheet from './Sheet.svelte';

	/** « Modifier la saga » : nom, nombre de tomes, mes livres (n° ou retirés), fusion, suppression. */
	type Props = {
		open: boolean;
		saga: {
			id: string;
			name: string;
			total: number;
			autoName: string;
			mine: boolean;
			custom: boolean;
		};
		books: { bookId: string; position: number; title: string; coverUrl: string | null }[];
		others: Promise<{ id: string; name: string }[]>;
		onclose: () => void;
	};
	let { open, saga, books, others, onclose }: Props = $props();

	let name = $state('');
	let total = $state<number | null>(null);
	let rows = $state<
		{
			bookId: string;
			title: string;
			coverUrl: string | null;
			position: number | null;
			removed: boolean;
		}[]
	>([]);
	let mergeInto = $state('');
	let busy = $state(false);
	let err = $state<string | null>(null);
	let confirm = $state<'merge' | 'delete' | 'reset' | null>(null);

	$effect(() => {
		if (!open) return;
		name = saga.name;
		total = saga.total;
		rows = books.map((b) => ({ ...b, removed: false }));
		mergeInto = '';
		err = null;
	});

	const slug = $derived(sagaSlug(saga.id));

	async function post(body: object) {
		const r = await fetch(resolve(`/sagas/${slug}/modifier`), {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify(body)
		});
		const d = await r.json().catch(() => null);
		if (!r.ok) throw new Error(d?.message ?? 'Erreur, réessaie');
		return d;
	}

	async function save(e: SubmitEvent) {
		e.preventDefault();
		err = null;
		if (!name.trim()) return (err = 'Donne un nom à la saga');
		if (!total || total < 1) return (err = 'Indique le nombre de tomes');
		if (rows.some((r) => !r.removed && !(Number(r.position) >= 1)))
			return (err = 'Indique le numéro de chaque tome (ou retire-le)');
		busy = true;
		try {
			await post({
				action: 'edit',
				name: name.trim(),
				total: Number(total),
				books: rows.map((r) => ({
					bookId: r.bookId,
					position: r.removed ? null : Number(r.position)
				}))
			});
			showToast({ title: 'Saga modifiée', sub: name.trim() });
			await invalidateAll();
			onclose();
		} catch (x) {
			err = (x as Error).message;
		} finally {
			busy = false;
		}
	}

	async function run(kind: 'merge' | 'delete' | 'reset') {
		busy = true;
		try {
			if (kind === 'merge') {
				const d: { count: number; moved: number[] } = await post({
					action: 'merge',
					into: mergeInto
				});
				const n = d.count;
				showToast(
					{
						title: `Sagas fusionnées · ${n} livre${n > 1 ? 's' : ''} déplacé${n > 1 ? 's' : ''}`,
						sub: d.moved.length
							? `N° déjà pris : placé${d.moved.length > 1 ? 's' : ''} en tome ${d.moved.join(', ')}. Corrige avec le crayon si besoin.`
							: undefined
					},
					d.moved.length ? 6000 : 2500
				);
				confirm = null;
				onclose();
				await goto(resolve(`/sagas/${sagaSlug(mergeInto)}`), { replaceState: true });
			} else if (kind === 'delete') {
				await post({ action: 'delete' });
				showToast({ title: 'Saga supprimée', sub: 'Tes livres restent dans ta bibliothèque' });
				confirm = null;
				onclose();
				await goto(resolve('/sagas'), { replaceState: true });
			} else {
				await post({ action: 'reset' });
				showToast({ title: 'Détection automatique rétablie' });
				confirm = null;
				await invalidateAll();
				onclose();
			}
		} catch (x) {
			err = (x as Error).message;
			confirm = null;
		} finally {
			busy = false;
		}
	}
</script>

<Sheet {open} label="Modifier la saga" {onclose}>
	<form onsubmit={save}>
		<label class="form-row">
			<span>Nom de la saga</span>
			<input class="form-input" bind:value={name} maxlength={120} autocomplete="off" />
		</label>
		<label class="form-row">
			<span>Nombre de tomes</span>
			<input
				class="form-input"
				type="number"
				inputmode="numeric"
				min="1"
				max="500"
				bind:value={total}
			/>
		</label>

		<div class="label-row">Mes livres dans cette saga</div>
		<div class="saga-edit-list">
			{#each rows as r (r.bookId)}
				<div class="saga-edit-row" class:removed={r.removed}>
					<Cover book={{ title: r.title, authors: [], coverUrl: r.coverUrl }} width={34} />
					<span class="saga-edit-title">{r.title}</span>
					{#if r.removed}
						<button class="btn-text" type="button" onclick={() => (r.removed = false)}
							>Remettre</button
						>
					{:else}
						<label class="tome-input">
							<small>Tome</small>
							<input
								type="number"
								inputmode="numeric"
								min="1"
								max="500"
								bind:value={r.position}
								aria-label="Numéro de tome de {r.title}"
							/>
						</label>
						<button
							class="ico-btn"
							type="button"
							aria-label="Retirer {r.title} de la saga"
							onclick={() => (r.removed = true)}><Icon name="x" /></button
						>
					{/if}
				</div>
			{:else}
				<p class="sheet-note">Aucun de tes livres n’est dans cette saga.</p>
			{/each}
		</div>
		<p class="sheet-note">
			<Icon name="lock" />Ces changements ne s’appliquent qu’à ta bibliothèque, pas à celle de tes
			amis. Un livre retiré reste dans ta bibliothèque.
		</p>

		{#if err}<p class="inline-error">{err}</p>{/if}
		<button class="btn btn-primary" type="submit" disabled={busy}>Enregistrer</button>
	</form>

	<div class="saga-edit-more">
		<div class="label-row">Fusionner avec une autre saga</div>
		<p class="sheet-note">Tes livres de « {saga.name} » rejoignent la saga choisie.</p>
		{#await others then list}
			<div class="merge-row">
				<select class="form-input" bind:value={mergeInto} aria-label="Saga de destination">
					<option value="">Choisir une saga…</option>
					{#each list as o (o.id)}<option value={o.id}>{o.name}</option>{/each}
				</select>
				<button
					class="btn btn-secondary"
					type="button"
					disabled={!mergeInto || busy}
					onclick={() => (confirm = 'merge')}>Fusionner</button
				>
			</div>
		{/await}

		{#if saga.custom && !saga.mine}
			<button class="btn btn-ghost" type="button" onclick={() => (confirm = 'reset')}
				><Icon name="undo" />Revenir à la détection automatique</button
			>
		{/if}
		<button class="btn-text danger" type="button" onclick={() => (confirm = 'delete')}
			>Supprimer la saga</button
		>
	</div>
</Sheet>

<ConfirmSheet
	open={confirm === 'merge'}
	title="Fusionner les sagas ?"
	text="Tes livres de « {saga.name} » passent dans la saga choisie, avec leur numéro de tome."
	icon="stack"
	confirmLabel="Fusionner"
	danger={false}
	{busy}
	onconfirm={() => run('merge')}
	onclose={() => (confirm = null)}
/>
<ConfirmSheet
	open={confirm === 'delete'}
	title="Supprimer la saga ?"
	text="Tes livres restent dans ta bibliothèque, ils ne seront simplement plus rangés dans « {saga.name} »."
	confirmLabel="Supprimer"
	{busy}
	onconfirm={() => run('delete')}
	onclose={() => (confirm = null)}
/>
<ConfirmSheet
	open={confirm === 'reset'}
	title="Revenir à l’automatique ?"
	text="Le nom « {saga.autoName} », le nombre de tomes et les numéros détectés automatiquement reviennent. Les livres que tu as ajoutés à cette saga retournent dans leur saga d’origine."
	icon="undo"
	confirmLabel="Rétablir"
	danger={false}
	{busy}
	onconfirm={() => run('reset')}
	onclose={() => (confirm = null)}
/>
