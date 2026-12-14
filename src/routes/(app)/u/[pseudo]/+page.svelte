<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { formatBooks } from '$lib/domain';
	import { formatRating } from '$lib/reading';
	import { avatarUrl, friendsSince, type Relation } from '$lib/friends';
	import { friendDo, type FriendAction } from '$lib/friends-client';
	import { navMemory } from '$lib/nav-memory.svelte';
	import { showToast } from '$lib/toast.svelte';
	import Avatar from '$lib/components/Avatar.svelte';
	import BookTile from '$lib/components/BookTile.svelte';
	import Cover from '$lib/components/Cover.svelte';
	import FolderTile from '$lib/components/FolderTile.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import Sheet from '$lib/components/Sheet.svelte';
	import Stars from '$lib/components/Stars.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const p = $derived(data.person);
	const pr = $derived(data.profile);
	const base = $derived(resolve(`/u/${data.person.username}/livres`));

	let menu = $state(false);
	// Année des chiffres (3 dernières années) ; avis et dossiers repliés
	let yi = $state(0);
	const yr = $derived(pr?.byYear[yi] ?? null);
	let reviewsShown = $state(3);
	let foldersAll = $state(false);
	let confirmRemove = $state(false);
	let busy = $state(false);

	function back(e: MouseEvent) {
		if (navMemory.inApp && history.length > 1) {
			e.preventDefault();
			history.back();
		}
	}

	async function act(action: FriendAction) {
		busy = true;
		try {
			const rel: Relation = await friendDo(p.username, action);
			const titles: Record<FriendAction, string> = {
				send: rel === 'friends' ? 'Vous êtes maintenant amis' : 'Demande envoyée',
				accept: 'Vous êtes maintenant amis',
				decline: 'Demande refusée',
				cancel: 'Demande annulée',
				remove: 'Retiré de tes amis'
			};
			showToast({ title: titles[action], sub: p.username });
			confirmRemove = false;
			await invalidateAll();
		} catch (e) {
			showToast({ title: (e as Error).message });
		} finally {
			busy = false;
		}
	}
</script>

<svelte:head><title>{p.username} · myBooks</title></svelte:head>

<main class="content">
	<header class="sub-head">
		<a class="ico-btn" href={resolve('/amis')} aria-label="Retour" onclick={back}
			><Icon name="back" /></a
		>
		<h1 class="sr-only">{p.username}</h1>
		{#if data.relation === 'friends'}<button
				class="ico-btn head-edit"
				type="button"
				aria-label="Plus d’actions"
				onclick={() => (menu = true)}><Icon name="dots" /></button
			>{/if}
	</header>

	<div class="profile-hero">
		<div class="avatar-xl">
			<Avatar username={p.username} version={p.avatarVersion} url={avatarUrl(p)} xl />
		</div>
		<h2>{p.username}</h2>
		<p>
			{data.relation === 'friends'
				? friendsSince(data.since)
				: `Lecteur depuis ${data.memberSince}`}
		</p>
	</div>

	{#if !pr}
		<div class="friend-cta">
			{#if data.relation === 'none'}
				<button class="btn btn-primary" type="button" disabled={busy} onclick={() => act('send')}
					><Icon name="plus" />Demander en ami</button
				>
			{:else if data.relation === 'sent'}
				<p class="friend-state"><Icon name="check" />Demande envoyée</p>
				<button class="btn btn-link" type="button" disabled={busy} onclick={() => act('cancel')}
					>Annuler la demande</button
				>
			{:else if data.relation === 'received'}
				<p class="friend-state">{p.username} veut être ton ami</p>
				<button class="btn btn-primary" type="button" disabled={busy} onclick={() => act('accept')}
					>Accepter</button
				>
				<button class="btn btn-link" type="button" disabled={busy} onclick={() => act('decline')}
					>Refuser</button
				>
			{/if}
			<p class="sheet-note">
				<Icon name="lock" />Son profil est privé : tu verras sa bibliothèque quand vous serez amis.
			</p>
		</div>
	{:else}
		<div class="year-chips" role="tablist" aria-label="Année">
			{#each pr.byYear as y, i (y.year)}
				<button
					type="button"
					role="tab"
					class="select-chip"
					class:on={yi === i}
					aria-selected={yi === i}
					onclick={() => (yi = i)}>{y.year}</button
				>
			{/each}
		</div>
		{#if yr}
			<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- chemin résolu -->
			<a class="stat-trio" href={base}>
				<div><b>{pr.total}</b><span>{pr.total > 1 ? 'livres' : 'livre'}</span></div>
				<div>
					<b>{yr.read}</b><span>{yr.read > 1 ? 'lus' : 'lu'} en {yr.year}</span>
				</div>
				<div>
					<b>{yr.goal ? `${yr.read}/${yr.goal}` : '–'}</b><span>défi {yr.year}</span>
				</div>
			</a>
		{/if}

		<a class="common-banner" href={resolve(`/u/${p.username}/commun`)}>
			<Icon name="books" />
			<span
				><b>{formatBooks(data.common)} en commun</b><small
					>{data.common ? 'Compare vos notes' : 'Pas encore de livre en commun'}</small
				></span
			>
			<Icon name="chev" class="chev" />
		</a>

		{#if pr.reading.length}
			<div class="section-head"><h2>En ce moment</h2></div>
			<div class="rail">
				{#each pr.reading as b (b.id)}
					<BookTile book={b} width={96} />
				{/each}
			</div>
		{/if}

		<div class="section-head">
			<h2>Sa wishlist <small class="count" style="display:inline">{pr.wishCount}</small></h2>
			<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- chemin résolu + vue -->
			{#if pr.wishCount}<a href={base + '?vue=wishlist'}>Voir tout</a>{/if}
		</div>
		{#if pr.wishlist.length}
			<div class="rail">
				{#each pr.wishlist as b (b.id)}
					<BookTile book={b} width={96} />
				{/each}
			</div>
		{:else}
			<p class="empty-line">Rien dans sa wishlist pour l’instant.</p>
		{/if}

		{#if pr.folders.length}
			<div class="section-head">
				<h2>
					Ses dossiers <small class="count" style="display:inline">{pr.folders.length}</small>
				</h2>
				{#if pr.folders.length > 3}<button type="button" onclick={() => (foldersAll = !foldersAll)}
						>{foldersAll ? 'Réduire' : 'Voir tout'}</button
					>{/if}
			</div>
			<div class={foldersAll ? 'folder-grid' : 'rail folder-rail'}>
				{#each pr.folders as f (f.id)}
					<FolderTile folder={f} href={`${base}?dossier=${f.id}`} />
				{/each}
			</div>
		{/if}

		{#if pr.reviews.length}
			<div class="section-head">
				<h2>Ses avis <small class="count" style="display:inline">{pr.reviewCount}</small></h2>
			</div>
			{#each pr.reviews.slice(0, reviewsShown) as r (r.book.id)}
				<a class="friend-review" href={resolve(`/livres/${r.book.id}`)}>
					<Cover book={r.book} width={50} />
					<span>
						<b>{r.book.title}</b>
						{#if r.rating}<span class="review-stars"
								><Stars value={r.rating} size={14} /><small>{formatRating(r.rating)}/5</small></span
							>{/if}
						{#if r.text}<p>{r.text}</p>{/if}
					</span>
				</a>
			{/each}
			{#if pr.reviews.length > reviewsShown}
				<button class="more-link" type="button" onclick={() => (reviewsShown += 5)}
					>Voir plus · {pr.reviews.length - reviewsShown} autre{pr.reviews.length - reviewsShown > 1
						? 's'
						: ''}</button
				>
			{:else if reviewsShown > 3}
				<button class="more-link" type="button" onclick={() => (reviewsShown = 3)}>Réduire</button>
			{/if}
		{/if}

		<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- chemin résolu -->
		<a class="btn btn-secondary" href={base} style="margin-top:24px"
			><Icon name="books" />Toute sa bibliothèque · {formatBooks(pr.total)}</a
		>
	{/if}
</main>

<Sheet open={menu} label="Actions" onclose={() => (menu = false)}>
	<div class="option-list">
		<button
			type="button"
			style="color:var(--danger)"
			onclick={() => {
				menu = false;
				confirmRemove = true;
			}}><span>Retirer de mes amis</span><Icon name="trash" /></button
		>
	</div>
</Sheet>

<Sheet
	open={confirmRemove}
	label="Retirer {p.username} de tes amis ?"
	onclose={() => (confirmRemove = false)}
	confirm
>
	<div class="big-icon danger"><Icon name="users" /></div>
	<h3>Retirer {p.username} de tes amis ?</h3>
	<p>Vous ne verrez plus vos bibliothèques. {p.username} ne sera pas prévenu.</p>
	<div class="sheet-actions">
		<button class="btn btn-ghost" type="button" onclick={() => (confirmRemove = false)}
			>Annuler</button
		>
		<button class="btn btn-danger" type="button" disabled={busy} onclick={() => act('remove')}
			>Retirer</button
		>
	</div>
</Sheet>
