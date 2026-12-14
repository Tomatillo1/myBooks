<script lang="ts">
	import { avatarUrl, recoTargetLabel, type RecoTarget } from '$lib/friends';
	import { showToast } from '$lib/toast.svelte';
	import Avatar from './Avatar.svelte';
	import Icon from './Icon.svelte';
	import Sheet from './Sheet.svelte';

	/**
	 * Recommander un livre : amis à cocher (avec ce qu'ils ont déjà de ce livre), petit mot, « Envoyer ».
	 * Impossible pour un ami qui l'a lu, le lit, ou à qui je l'ai déjà recommandé.
	 */
	type Props = { open: boolean; bookId: string; title: string; onclose: () => void };
	let { open, bookId, title, onclose }: Props = $props();

	const SHOWN = 5;
	let friends = $state<RecoTarget[] | null>(null);
	let picked = $state<string[]>([]);
	let message = $state('');
	let q = $state('');
	let all = $state(false);
	let busy = $state(false);
	let err = $state<string | null>(null);

	$effect(() => {
		if (!open) return;
		friends = null;
		picked = [];
		message = '';
		q = '';
		all = false;
		err = null;
		fetch(`/livres/${bookId}/recommander`)
			.then((r) => r.json())
			.then((d) => (friends = d.friends))
			.catch(() => (err = 'Erreur de chargement, réessaie'));
	});

	const filtered = $derived(
		(friends ?? []).filter((f) => f.username.toLowerCase().includes(q.trim().toLowerCase()))
	);
	// 5 amis, puis « Voir les N autres » (et une recherche par pseudo au-delà de 8 amis)
	const shown = $derived(all || q.trim() ? filtered : filtered.slice(0, SHOWN));
	const available = $derived((friends ?? []).filter((f) => f.available).length);

	function toggle(f: RecoTarget) {
		if (!f.available) return;
		picked = picked.includes(f.username)
			? picked.filter((x) => x !== f.username)
			: [...picked, f.username];
	}

	async function send() {
		busy = true;
		err = null;
		try {
			const r = await fetch(`/livres/${bookId}/recommander`, {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ usernames: picked, message: message.trim() || null })
			});
			const d = await r.json().catch(() => null);
			if (!r.ok) throw new Error(d?.message ?? 'Erreur, réessaie');
			showToast({
				title: `Recommandé à ${d.count > 1 ? `${d.count} amis` : picked[0]}`,
				sub: title
			});
			onclose();
		} catch (e) {
			err = (e as Error).message;
		} finally {
			busy = false;
		}
	}
</script>

<Sheet {open} label="Recommander à un ami" {onclose}>
	<h3 class="sheet-title">Recommander à un ami</h3>
	<p class="sheet-sub">{title}</p>
	{#if !friends}
		<p class="empty-line">{err ?? 'Chargement…'}</p>
	{:else if !friends.length}
		<p class="empty-line">
			Tu n’as pas encore d’amis. Ajoute-en depuis l’onglet Amis pour leur recommander des livres.
		</p>
	{:else}
		{#if friends.length > 8}
			<form class="search reco-search" role="search" onsubmit={(e) => e.preventDefault()}>
				<Icon name="search" />
				<input
					type="search"
					placeholder="Rechercher un ami"
					bind:value={q}
					autocapitalize="off"
					autocomplete="off"
				/>
			</form>
		{/if}
		<div class="reco-pick">
			{#each shown as f (f.username)}
				<button
					type="button"
					class="reco-friend"
					class:on={picked.includes(f.username)}
					class:off={!f.available}
					disabled={!f.available}
					aria-pressed={picked.includes(f.username)}
					onclick={() => toggle(f)}
				>
					<span class="person-avatar"
						><Avatar username={f.username} version={f.avatarVersion} url={avatarUrl(f)} /></span
					>
					<span class="person-txt"><b>{f.username}</b><small>{recoTargetLabel(f)}</small></span>
					{#if f.available}<Icon
							name={picked.includes(f.username) ? 'check-square' : 'square'}
						/>{/if}
				</button>
			{:else}
				<p class="empty-line">Aucun ami ne s’appelle comme ça.</p>
			{/each}
			{#if !all && !q.trim() && filtered.length > SHOWN}
				<button class="more-link" type="button" onclick={() => (all = true)}
					>Voir les {filtered.length - SHOWN} autres</button
				>
			{/if}
		</div>
		{#if !available}
			<p class="sheet-note">
				<Icon name="check-circle" />Tes amis l’ont déjà lu, le lisent ou l’ont déjà reçu de toi.
			</p>
		{:else}
			<label class="form-row">
				<span class="label-row">Un petit mot <span>· facultatif</span></span>
				<textarea
					class="text-area"
					rows="3"
					maxlength="300"
					placeholder="Pourquoi il va lui plaire…"
					bind:value={message}
				></textarea>
			</label>
			{#if err}<p class="inline-error">{err}</p>{/if}
			<button class="btn btn-primary" type="button" disabled={busy || !picked.length} onclick={send}
				><Icon name="paper-plane" />{picked.length > 1
					? `Envoyer à ${picked.length} amis`
					: 'Envoyer'}</button
			>
		{/if}
	{/if}
</Sheet>
