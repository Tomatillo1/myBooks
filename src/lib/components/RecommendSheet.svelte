<script lang="ts">
	import { avatarUrl, type Person } from '$lib/friends';
	import { showToast } from '$lib/toast.svelte';
	import Avatar from './Avatar.svelte';
	import Icon from './Icon.svelte';
	import Sheet from './Sheet.svelte';

	/** Recommander un livre : amis à cocher, petit mot facultatif, « Envoyer ». */
	type Props = { open: boolean; bookId: string; title: string; onclose: () => void };
	let { open, bookId, title, onclose }: Props = $props();

	type Target = Person & { sent: boolean; has: boolean };
	let friends = $state<Target[] | null>(null);
	let picked = $state<string[]>([]);
	let message = $state('');
	let busy = $state(false);
	let err = $state<string | null>(null);

	$effect(() => {
		if (!open) return;
		friends = null;
		picked = [];
		message = '';
		err = null;
		fetch(`/livres/${bookId}/recommander`)
			.then((r) => r.json())
			.then((d) => (friends = d.friends))
			.catch(() => (err = 'Erreur de chargement, réessaie'));
	});

	function toggle(u: string) {
		picked = picked.includes(u) ? picked.filter((x) => x !== u) : [...picked, u];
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
		<div class="reco-pick">
			{#each friends as f (f.username)}
				<button
					type="button"
					class="reco-friend"
					class:on={picked.includes(f.username)}
					aria-pressed={picked.includes(f.username)}
					onclick={() => toggle(f.username)}
				>
					<span class="person-avatar"
						><Avatar username={f.username} version={f.avatarVersion} url={avatarUrl(f)} /></span
					>
					<span class="person-txt"
						><b>{f.username}</b>{#if f.has}<small>l’a déjà dans sa bibliothèque</small
							>{:else if f.sent}<small>déjà recommandé par toi</small>{/if}</span
					>
					<Icon name={picked.includes(f.username) ? 'check-square' : 'square'} />
				</button>
			{/each}
		</div>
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
</Sheet>
