<script lang="ts">
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import { showToast } from '$lib/toast.svelte';
	import Avatar from '$lib/components/Avatar.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import OfflineBanner from '$lib/components/OfflineBanner.svelte';
	import ChallengeRing from '$lib/components/ChallengeRing.svelte';
	import ChallengeSheet from '$lib/components/ChallengeSheet.svelte';
	import { formatBooks } from '$lib/domain';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const AVATAR_MAX = 2 * 1024 * 1024;
	const AVATAR_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
	let busy = $state(false);
	let avatarForm: HTMLFormElement | undefined = $state();
	let avatarError = $state<string | null>(null);

	const since = $derived(new Date(data.user.createdAt).getFullYear());

	function onAvatarPick(e: Event) {
		const input = e.currentTarget as HTMLInputElement;
		const f = input.files?.[0];
		avatarError = null;
		if (!f) return;
		if (!AVATAR_TYPES.includes(f.type)) avatarError = 'Formats acceptés : JPEG, PNG ou WebP';
		else if (f.size > AVATAR_MAX) avatarError = 'Image trop lourde (2 Mo maximum)';
		if (avatarError) {
			input.value = '';
			return;
		}
		avatarForm?.requestSubmit();
	}

	let challengeOpen = $state(false);
	const sm = $derived(data.summary);
	const ch = $derived(sm.challenge);
</script>

<svelte:head><title>Profil · myBooks</title></svelte:head>

<main class="content">
	<OfflineBanner />
	<header class="lib-head">
		<h1>Profil</h1>
		<div class="head-actions">
			<a class="ico-btn" href={resolve('/profil/reglages')} aria-label="Réglages"
				><Icon name="gear" /></a
			>
		</div>
	</header>

	<div class="profile-hero">
		<div class="avatar-xl">
			<Avatar username={data.user.username} version={data.user.avatarVersion} xl />
			<form
				bind:this={avatarForm}
				method="POST"
				action="?/avatar"
				enctype="multipart/form-data"
				use:enhance={() => {
					busy = true;
					return async ({ result, update }) => {
						busy = false;
						if (result.type === 'failure')
							avatarError = (result.data?.message as string) ?? 'Erreur';
						else if (result.type === 'success') showToast({ title: 'Photo mise à jour' });
						await update();
					};
				}}
			>
				<label class="avatar-edit" aria-label="Changer de photo">
					<Icon name="camera" />
					<input
						type="file"
						name="avatar"
						accept="image/jpeg,image/png,image/webp"
						onchange={onAvatarPick}
						disabled={busy}
					/>
				</label>
			</form>
		</div>
		<h2>{data.user.username}</h2>
		<p>Lecteur depuis {since}</p>
		{#if avatarError}<p class="form-error" role="alert" style="margin-top:10px">
				{avatarError}
			</p>{/if}
	</div>

	<!-- Défi de l'année -->
	<button class="challenge-card" type="button" onclick={() => (challengeOpen = true)}>
		{#if ch.goal}
			<ChallengeRing read={ch.read} goal={ch.goal} />
			<div>
				<span class="kicker">DÉFI {ch.year}</span>
				<b>{ch.read} / {formatBooks(ch.goal)}</b>
				<small class:ahead={ch.diff > 0} class:behind={ch.diff < 0}
					>{ch.done
						? 'Défi réussi, bravo !'
						: ch.diff > 0
							? `En avance de ${formatBooks(ch.diff)}`
							: ch.diff < 0
								? `En retard de ${formatBooks(-ch.diff)}`
								: 'Pile dans les temps'}</small
				>
			</div>
		{:else}
			<span class="big-icon small"><Icon name="target" /></span>
			<div>
				<span class="kicker">DÉFI {ch.year}</span>
				<b>Fixe-toi un défi</b>
				<small
					>Combien de livres cette année ?{ch.read
						? ` Déjà ${formatBooks(ch.read)} lus.`
						: ''}</small
				>
			</div>
		{/if}
		<Icon name="chev" class="chev" />
	</button>

	<!-- Aperçu statistiques -->
	<div class="section-head">
		<h2>Statistiques {ch.year}</h2>
		<a href={resolve('/profil/stats')}>Voir tout</a>
	</div>
	<a class="stat-trio" href={resolve('/profil/stats')}>
		<div>
			<b>{sm.year.count}</b><span>{sm.year.count > 1 ? 'livres lus' : 'livre lu'}</span>
		</div>
		<div><b>{sm.year.pages.toLocaleString('fr-FR')}</b><span>pages</span></div>
		<div>
			<b>{sm.year.avgRating ? sm.year.avgRating.toLocaleString('fr-FR') : '–'}</b><span
				>note moyenne</span
			>
		</div>
	</a>

	<!-- Citations -->
	<div class="section-head">
		<h2>Mes citations</h2>
		{#if sm.quoteCount}<a href={resolve('/profil/citations')}>Tout voir · {sm.quoteCount}</a>{/if}
	</div>
	{#if sm.lastQuote}
		<a class="quote-card big" href={resolve(`/livres/${sm.lastQuote.book.id}`)}>
			{#if sm.lastQuote.text}<p>« {sm.lastQuote.text} »</p>{/if}
			{#if sm.lastQuote.imageUrl}<img
					class="quote-thumb"
					src={sm.lastQuote.imageUrl}
					alt="Page photographiée"
					loading="lazy"
				/>{/if}
			<small
				>{sm.lastQuote.book.title}{sm.lastQuote.page ? ` · page ${sm.lastQuote.page}` : ''}</small
			>
		</a>
	{:else}
		<p class="empty-line">
			Ajoute des citations depuis la fiche d’un livre (section « Mes citations »).
		</p>
	{/if}

	<div class="soon" style="margin-top:22px">
		<Icon name="import" />
		<div>
			<b>Importer depuis Babelio</b>
			<p>Récupère ta bibliothèque Babelio (fichier CSV).</p>
			<span class="step">Étape 5</span>
		</div>
	</div>

	<div class="rows" style="margin-top:22px">
		<a class="row-link" href={resolve('/profil/reglages')}
			><Icon name="gear" /><span>Réglages et compte</span><Icon name="chev" class="chev" /></a
		>
	</div>
</main>

<ChallengeSheet
	open={challengeOpen}
	year={ch.year}
	goal={ch.goal}
	onclose={() => (challengeOpen = false)}
/>
