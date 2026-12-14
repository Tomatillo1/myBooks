<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import { resolve } from '$app/paths';
	import {
		avatarUrl,
		friendsSince,
		type Person,
		type PersonRow,
		type Relation
	} from '$lib/friends';
	import { friendDo, shareInvite, type FriendAction } from '$lib/friends-client';
	import { showToast } from '$lib/toast.svelte';
	import Avatar from '$lib/components/Avatar.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import OfflineBanner from '$lib/components/OfflineBanner.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	// Fil et Recommandations arrivent à l'étape 6b : l'onglet Amis est ouvert par défaut
	let tab = $state<'fil' | 'amis' | 'reco'>('amis');

	// Recherche de pseudos pendant la frappe
	let q = $state('');
	let results = $state<PersonRow[] | null>(null);
	let searching = $state(false);
	let timer: ReturnType<typeof setTimeout> | undefined;
	let lastQ = '';
	function oninput() {
		clearTimeout(timer);
		const s = q.trim();
		if (s.length < 2) {
			results = null;
			return;
		}
		timer = setTimeout(() => search(s), 250);
	}
	async function search(s: string) {
		lastQ = s;
		searching = true;
		try {
			const r = await fetch(`/amis/recherche?q=${encodeURIComponent(s)}`);
			const d = await r.json();
			if (s === lastQ) results = d.people;
		} finally {
			if (s === lastQ) searching = false;
		}
	}

	let busy = $state<string | null>(null);
	const DONE: Record<FriendAction, string> = {
		send: 'Demande envoyée',
		accept: 'Vous êtes maintenant amis',
		decline: 'Demande refusée',
		cancel: 'Demande annulée',
		remove: 'Ami retiré'
	};
	async function act(p: Person, action: FriendAction) {
		busy = p.username;
		try {
			const rel: Relation = await friendDo(p.username, action);
			if (results)
				results = results.map((x) => (x.username === p.username ? { ...x, relation: rel } : x));
			showToast({
				title: action === 'send' && rel === 'friends' ? 'Vous êtes maintenant amis' : DONE[action],
				sub: p.username
			});
			await invalidateAll();
		} catch (e) {
			showToast({ title: (e as Error).message });
		} finally {
			busy = null;
		}
	}

	async function invite() {
		const r = await shareInvite(data.user.username);
		if (r === 'copied')
			showToast({ title: 'Lien d’invitation copié', sub: 'Colle-le dans un message' });
	}
</script>

<svelte:head><title>Amis · myBooks</title></svelte:head>

{#snippet person(p: Person, sub?: string)}
	<span class="person-avatar"
		><Avatar username={p.username} version={p.avatarVersion} url={avatarUrl(p)} /></span
	>
	<span class="person-txt"
		><b>{p.username}</b>{#if sub}<small>{sub}</small>{/if}</span
	>
{/snippet}

<main class="content">
	<OfflineBanner />
	<header class="lib-head"><h1>Amis</h1></header>
	<nav class="tabs" aria-label="Amis">
		<button type="button" class="tab" class:active={tab === 'fil'} onclick={() => (tab = 'fil')}
			>Fil</button
		>
		<button type="button" class="tab" class:active={tab === 'amis'} onclick={() => (tab = 'amis')}
			>Amis <small>{data.friends.length}</small></button
		>
		<button type="button" class="tab" class:active={tab === 'reco'} onclick={() => (tab = 'reco')}
			>Recommandations</button
		>
	</nav>

	{#if tab !== 'amis'}
		<div class="soon">
			<Icon name={tab === 'fil' ? 'users' : 'paper-plane'} />
			<div>
				<b
					>{tab === 'fil'
						? 'Le fil d’activité arrive bientôt'
						: 'Les recommandations arrivent bientôt'}</b
				>
				<p>
					{tab === 'fil'
						? 'Ce que lisent tes amis : livres finis, commencés, avis.'
						: 'Conseille un livre à un ami depuis sa fiche, et retrouve ici ceux qu’on t’a conseillés.'}
				</p>
				<span class="step">Étape 6b</span>
			</div>
		</div>
	{:else}
		<form
			class="search friend-search"
			role="search"
			onsubmit={(e) => {
				e.preventDefault();
				clearTimeout(timer);
				if (q.trim().length >= 2) search(q.trim());
			}}
		>
			<Icon name="search" />
			<input
				type="search"
				placeholder="Rechercher un pseudo"
				bind:value={q}
				{oninput}
				autocapitalize="off"
				autocomplete="off"
				spellcheck="false"
				enterkeyhint="search"
			/>
		</form>

		{#if results}
			<div class="person-list">
				{#each results as p (p.username)}
					<div class="person-row">
						<a class="person-link" href={resolve(`/u/${p.username}`)}>{@render person(p)}</a>
						{#if p.relation === 'none'}
							<button
								class="btn btn-primary btn-sm"
								type="button"
								disabled={busy === p.username}
								onclick={() => act(p, 'send')}><Icon name="plus" />Ajouter</button
							>
						{:else if p.relation === 'sent'}
							<button
								class="btn btn-link btn-sm"
								type="button"
								disabled={busy === p.username}
								onclick={() => act(p, 'cancel')}>Annuler la demande</button
							>
						{:else if p.relation === 'received'}
							<button
								class="btn btn-primary btn-sm"
								type="button"
								disabled={busy === p.username}
								onclick={() => act(p, 'accept')}>Accepter</button
							>
						{:else}
							<span class="friend-chip"><Icon name="check" />Ami</span>
						{/if}
					</div>
				{:else}
					<p class="empty-line">
						{searching ? 'Recherche…' : `Aucun pseudo ne contient « ${q.trim()} ».`}
					</p>
				{/each}
			</div>
		{/if}

		<button class="btn btn-secondary invite-btn" type="button" onclick={invite}
			><Icon name="paper-plane" />Inviter un ami sur myBooks</button
		>

		{#if data.received.length}
			<div class="section-head">
				<h2>Demandes reçues <small class="count">{data.received.length}</small></h2>
			</div>
			<div class="person-list">
				{#each data.received as p (p.username)}
					<div class="person-row">
						<a class="person-link" href={resolve(`/u/${p.username}`)}
							>{@render person(p, 'veut être ton ami')}</a
						>
						<span class="person-actions">
							<button
								class="btn btn-primary btn-sm"
								type="button"
								disabled={busy === p.username}
								onclick={() => act(p, 'accept')}>Accepter</button
							>
							<button
								class="ico-btn"
								type="button"
								aria-label="Refuser"
								disabled={busy === p.username}
								onclick={() => act(p, 'decline')}><Icon name="x" /></button
							>
						</span>
					</div>
				{/each}
			</div>
		{/if}

		{#if data.sent.length}
			<div class="section-head"><h2>Demandes envoyées</h2></div>
			<div class="person-list">
				{#each data.sent as p (p.username)}
					<div class="person-row">
						<a class="person-link" href={resolve(`/u/${p.username}`)}
							>{@render person(p, 'en attente')}</a
						>
						<button
							class="btn btn-link btn-sm"
							type="button"
							disabled={busy === p.username}
							onclick={() => act(p, 'cancel')}>Annuler</button
						>
					</div>
				{/each}
			</div>
		{/if}

		<div class="section-head">
			<h2>Mes amis <small class="count">{data.friends.length}</small></h2>
		</div>
		{#if data.friends.length}
			<div class="person-list">
				{#each data.friends as p (p.username)}
					<a class="person-row person-link" href={resolve(`/u/${p.username}`)}
						>{@render person(p, friendsSince(p.since))}<Icon name="chev" class="chev" /></a
					>
				{/each}
			</div>
		{:else}
			<p class="empty-line">
				Pas encore d’amis. Cherche un pseudo ci-dessus, ou envoie ton lien d’invitation.
			</p>
		{/if}
		<p class="sheet-note">
			<Icon name="lock" />Seuls tes amis voient ta bibliothèque, tes dossiers « Amis » et tes avis «
			Amis ». Les autres ne voient que ton pseudo et ta photo.
		</p>
	{/if}
</main>
