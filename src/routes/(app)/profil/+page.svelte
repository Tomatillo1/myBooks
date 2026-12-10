<script lang="ts">
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import { showToast } from '$lib/toast.svelte';
	import Avatar from '$lib/components/Avatar.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import OfflineBanner from '$lib/components/OfflineBanner.svelte';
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

	const SOON = [
		{
			icon: 'target',
			title: 'Défi 2027',
			text: 'Fixe-toi un nombre de livres à lire dans l’année.',
			step: 3
		},
		{
			icon: 'chart',
			title: 'Statistiques',
			text: 'Livres et pages lus, genres et auteurs préférés.',
			step: 3
		},
		{
			icon: 'quotes',
			title: 'Mes citations',
			text: 'Toutes tes citations favorites, avec la page.',
			step: 3
		},
		{
			icon: 'import',
			title: 'Importer depuis Babelio',
			text: 'Récupère ta bibliothèque Babelio (fichier CSV).',
			step: 5
		}
	];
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

	{#each SOON as s (s.title)}
		<div class="soon">
			<Icon name={s.icon} />
			<div>
				<b>{s.title}</b>
				<p>{s.text}</p>
				<span class="step">Étape {s.step}</span>
			</div>
		</div>
	{/each}

	<div class="rows" style="margin-top:22px">
		<a class="row-link" href={resolve('/profil/reglages')}
			><Icon name="gear" /><span>Réglages et compte</span><Icon name="chev" class="chev" /></a
		>
	</div>
</main>
