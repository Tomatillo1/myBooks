<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { onMount, untrack } from 'svelte';
	import type { BookSummary, Entry } from '$lib/books';
	import {
		avatarUrl,
		friendsSince,
		timeAgo,
		type FeedItem,
		type Person,
		type PersonRow,
		type RecoItem,
		type Relation
	} from '$lib/friends';
	import { friendDo, shareInvite, type FriendAction } from '$lib/friends-client';
	import { showToast } from '$lib/toast.svelte';
	import Avatar from '$lib/components/Avatar.svelte';
	import AddSheet from '$lib/components/AddSheet.svelte';
	import BookRow from '$lib/components/BookRow.svelte';
	import BookTile from '$lib/components/BookTile.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import OfflineBanner from '$lib/components/OfflineBanner.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	// Onglet ouvert : Fil par défaut (« ?onglet=amis » / « ?onglet=recos » pour y aller directement)
	let tab = $state<'fil' | 'amis' | 'recos'>(untrack(() => data.tab));

	// Ma place pour les livres affichés (pastille de statut ou « + »), mise à jour après un ajout
	let mine = $state<Record<string, Entry | null>>({});
	const entryOf = (id: string): Entry | null =>
		id in mine
			? mine[id]
			: ((data.feed.entries as Record<string, Entry>)[id] ??
				(data.recos.entries as Record<string, Entry>)[id] ??
				null);
	let adding = $state<BookSummary | null>(null);

	// Fil : page suivante chargée à la demande
	let older = $state<FeedItem[]>([]);
	let cursor = $state<string | null | undefined>(undefined);
	const feedItems = $derived([...data.feed.items, ...older]);
	const next = $derived(cursor === undefined ? data.feed.next : cursor);
	let loadingMore = $state(false);
	async function loadMore() {
		if (!next) return;
		loadingMore = true;
		try {
			const d = await (await fetch(`/amis/fil?avant=${encodeURIComponent(next)}`)).json();
			older = [...older, ...d.items];
			mine = { ...d.entries, ...mine };
			cursor = d.next;
		} finally {
			loadingMore = false;
		}
	}
	const VERB: Record<FeedItem['kind'], string> = {
		ADDED: 'a ajouté',
		STARTED: 'a commencé',
		FINISHED: 'a fini',
		REVIEWED: 'a donné son avis sur'
	};

	// Recommandations
	const received = $derived(data.recos.received.filter((r) => r.status !== 'HIDDEN'));
	const hidden = $derived(data.recos.received.filter((r) => r.status === 'HIDDEN'));
	const unseen = $derived(data.recos.received.filter((r) => !r.seen && r.status === 'NEW').length);
	let showHidden = $state(false);
	async function openRecos() {
		tab = 'recos';
		if (!unseen) return;
		await fetch('/amis/recos/vu', { method: 'POST' });
		await invalidateAll();
	}
	// Arrivé directement sur les recommandations : elles sont vues
	onMount(() => {
		if (tab === 'recos') openRecos();
	});
	async function recoDo(r: RecoItem, action: 'wishlist' | 'hide' | 'restore') {
		busy = r.id;
		try {
			const res = await fetch(`/amis/recos/${r.id}`, {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ action })
			});
			const d = await res.json().catch(() => null);
			if (!res.ok) throw new Error(d?.message ?? 'Erreur, réessaie');
			if (action === 'wishlist') mine = { ...mine, [r.book.id]: d.entry };
			showToast({
				title:
					action === 'wishlist'
						? 'Ajouté à ta wishlist'
						: action === 'hide'
							? 'Recommandation ignorée'
							: 'Recommandation remise',
				sub: r.book.title
			});
			await invalidateAll();
		} catch (e) {
			showToast({ title: (e as Error).message });
		} finally {
			busy = null;
		}
	}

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

{#snippet reco(r: RecoItem)}
	<div class="reco-card" class:dim={r.status === 'HIDDEN'}>
		<p class="feed-line">
			<a href={resolve(`/u/${r.person.username}`)}><b>{r.person.username}</b></a> te recommande
			<small>· {timeAgo(r.at)}</small>
		</p>
		<BookRow book={r.book} entry={entryOf(r.book.id)} onedit={() => (adding = r.book)} />
		{#if r.message}<p class="feed-review">« {r.message} »</p>{/if}
		<div class="reco-actions">
			{#if r.status === 'NEW'}
				{#if entryOf(r.book.id)?.wishlist}
					<span class="reco-state"><Icon name="heart" fill />Déjà dans ta wishlist</span>
				{:else}
					<button
						class="btn btn-primary btn-sm"
						type="button"
						disabled={busy === r.id}
						onclick={() => recoDo(r, 'wishlist')}><Icon name="heart" />Ajouter à ma wishlist</button
					>
				{/if}
				<button
					class="btn btn-link btn-sm"
					type="button"
					disabled={busy === r.id}
					onclick={() => recoDo(r, 'hide')}>Ignorer</button
				>
			{:else if r.status === 'ADDED'}
				<span class="reco-state"><Icon name="heart" fill />Ajouté à ta wishlist</span>
			{:else}
				<span class="reco-state muted">Ignorée</span>
				<button
					class="btn btn-link btn-sm"
					type="button"
					disabled={busy === r.id}
					onclick={() => recoDo(r, 'restore')}>Remettre</button
				>
			{/if}
		</div>
	</div>
{/snippet}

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
			>Amis <small>{data.friends.length}</small>{#if data.received.length}<span class="tab-dot"
				></span>{/if}</button
		>
		<button type="button" class="tab" class:active={tab === 'recos'} onclick={openRecos}
			>Recommandations{#if unseen}<span class="tab-dot"></span>{/if}</button
		>
	</nav>

	{#if tab === 'fil'}
		{#if !data.feed.hasFriends}
			<div class="empty">
				<div class="big-icon"><Icon name="users" /></div>
				<h3>Ton fil est vide</h3>
				<p>Ajoute des amis pour voir ce qu’ils lisent : livres commencés, finis, avis.</p>
				<button class="btn btn-primary" type="button" onclick={() => (tab = 'amis')}
					>Trouver des amis</button
				>
			</div>
		{:else if !feedItems.length}
			<p class="empty-line" style="margin-top:18px">
				Rien de neuf pour l’instant. Quand tes amis ajoutent, commencent ou finissent un livre, ça
				s’affiche ici.
			</p>
		{:else}
			<div class="feed">
				{#each feedItems as it (it.id)}
					<article class="feed-item">
						<a class="person-avatar" href={resolve(`/u/${it.person.username}`)}
							><Avatar
								username={it.person.username}
								version={it.person.avatarVersion}
								url={avatarUrl(it.person)}
							/></a
						>
						<div class="feed-body">
							<p class="feed-line">
								<a href={resolve(`/u/${it.person.username}`)}><b>{it.person.username}</b></a>
								{it.books.length > 1 ? `a ajouté ${it.books.length} livres` : VERB[it.kind]}
								<small>· {timeAgo(it.at)}</small>
							</p>
							{#if it.books.length > 1}
								<div class="rail feed-rail">
									{#each it.books as bk (bk.id)}
										<BookTile book={bk} entry={entryOf(bk.id)} width={64} />
									{/each}
								</div>
							{:else}
								{@const bk = it.books[0]}
								<BookRow
									book={{ ...bk, rating: it.rating }}
									entry={entryOf(bk.id)}
									onedit={() => (adding = bk)}
								/>
								{#if it.review}<p class="feed-review">« {it.review} »</p>{/if}
							{/if}
						</div>
					</article>
				{/each}
			</div>
			{#if next}
				<button class="btn btn-secondary" type="button" disabled={loadingMore} onclick={loadMore}
					>{loadingMore ? 'Chargement…' : 'Voir plus'}</button
				>
			{/if}
		{/if}
	{:else if tab === 'recos'}
		{#if !data.recos.received.length && !data.recos.sent.length}
			<div class="empty">
				<div class="big-icon"><Icon name="paper-plane" /></div>
				<h3>Aucune recommandation</h3>
				<p>
					Sur la fiche d’un livre, menu ••• › « Recommander à un ami ». Celles qu’on te fait
					arrivent ici.
				</p>
			</div>
		{/if}
		{#if received.length}
			<div class="section-head"><h2>Pour toi</h2></div>
			{#each received as r (r.id)}
				{@render reco(r)}
			{/each}
		{/if}
		{#if hidden.length}
			<button class="more-link" type="button" onclick={() => (showHidden = !showHidden)}
				>{showHidden ? 'Cacher' : 'Voir'} les recommandations ignorées · {hidden.length}</button
			>
			{#if showHidden}
				{#each hidden as r (r.id)}
					{@render reco(r)}
				{/each}
			{/if}
		{/if}
		{#if data.recos.sent.length}
			<div class="section-head"><h2>Envoyées</h2></div>
			{#each data.recos.sent as r (r.id)}
				<div class="reco-card sent">
					<p class="feed-line">
						À <a href={resolve(`/u/${r.person.username}`)}><b>{r.person.username}</b></a>
						<small>· {timeAgo(r.at)}</small>
						{#if r.status === 'ADDED'}<span class="reco-state"
								><Icon name="heart" fill />dans sa wishlist</span
							>{/if}
					</p>
					<BookRow book={r.book} entry={entryOf(r.book.id)} onedit={() => (adding = r.book)} />
					{#if r.message}<p class="feed-review">« {r.message} »</p>{/if}
				</div>
			{/each}
		{/if}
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

<AddSheet
	book={adding}
	entry={adding ? entryOf(adding.id) : null}
	onclose={() => (adding = null)}
	onsaved={(id, e) => (mine = { ...mine, [id]: e })}
/>
