<script lang="ts">
	import { enhance } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { showToast } from '$lib/toast.svelte';
	import Field from '$lib/components/Field.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import OfflineBanner from '$lib/components/OfflineBanner.svelte';
	import PasswordRules from '$lib/components/PasswordRules.svelte';
	import Sheet from '$lib/components/Sheet.svelte';
	import Topbar from '$lib/components/Topbar.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	let username = $state('');
	let email = $state('');
	let currentPassword = $state('');
	let newPassword = $state('');
	let confirm = $state('');
	let pwdOpen = $state(false);
	let sheet = $state<'save' | 'logout' | 'delete' | null>(null);
	let deletePwd = $state('');
	let busy = $state(false);
	let profileForm: HTMLFormElement | undefined = $state();

	function resetFields() {
		username = data.user.username;
		email = data.user.email;
		currentPassword = newPassword = confirm = '';
	}
	$effect(() => {
		// Réinitialise quand les données serveur changent (après enregistrement)
		void data.user.username;
		void data.user.email;
		resetFields();
	});
	$effect(() => {
		if (form?.scope === 'update' && 'values' in form && form.values) {
			username = form.values.username;
			email = form.values.email;
			if (form.errors?.currentPassword || form.errors?.newPassword || form.errors?.confirm)
				pwdOpen = true;
		}
	});

	const errors = $derived<Record<string, string>>(
		form?.scope === 'update' && 'errors' in form ? (form.errors ?? {}) : {}
	);
	const usernameDirty = $derived(username.trim() !== data.user.username);
	const emailDirty = $derived(email.trim().toLowerCase() !== data.user.email);
	const pwdDirty = $derived(newPassword !== '');
	const dirty = $derived(usernameDirty || emailDirty || pwdDirty);

	// Réglages › Sagas : affiche ou cache les boutons d'édition (les corrections restent)
	let sagaEdit = $derived(data.user.sagaEdit);
	let prefBusy = $state(false);
	async function toggleSagaEdit() {
		const on = !sagaEdit;
		sagaEdit = on;
		prefBusy = true;
		try {
			const r = await fetch(resolve('/profil/reglages/preferences'), {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ sagaEdit: on })
			});
			if (!r.ok) throw new Error();
			showToast({
				title: on ? 'Modification des sagas activée' : 'Modification des sagas désactivée',
				sub: on ? undefined : 'Tes changements sont gardés'
			});
			await invalidateAll();
		} catch {
			sagaEdit = !on;
			showToast({ title: 'Erreur, réessaie' });
		} finally {
			prefBusy = false;
		}
	}
</script>

<svelte:head><title>Réglages · myBooks</title></svelte:head>

<Topbar title="Réglages" back={resolve('/profil')} />
<main class="content">
	<OfflineBanner />
	<form
		bind:this={profileForm}
		method="POST"
		action="?/update"
		novalidate
		onsubmit={(e) => {
			if (sheet !== 'save') {
				e.preventDefault();
				if (dirty) sheet = 'save';
			}
		}}
		use:enhance={() => {
			busy = true;
			return async ({ result, update }) => {
				busy = false;
				sheet = null;
				if (result.type === 'success') {
					showToast({ title: 'Modifications enregistrées' });
					pwdOpen = false;
				}
				await update({ reset: false });
			};
		}}
	>
		{#if errors.form}<p class="form-error" role="alert">{errors.form}</p>{/if}
		<div class="section-title" style="margin-top:8px">Compte</div>
		<Field
			label="Pseudo"
			name="username"
			icon="user"
			autocomplete="username"
			maxlength={20}
			bind:value={username}
			dirty={usernameDirty}
			error={errors.username}
		/>
		<Field
			label="Email"
			name="email"
			icon="mail"
			type="email"
			autocomplete="email"
			bind:value={email}
			dirty={emailDirty}
			error={errors.email}
		/>
		{#if emailDirty && !pwdOpen}
			<Field
				label="Mot de passe actuel (requis pour changer d’email)"
				name="currentPassword"
				icon="lock"
				type="password"
				autocomplete="current-password"
				reveal
				bind:value={currentPassword}
				error={errors.currentPassword}
			/>
		{/if}

		<div class="section-title">Sécurité</div>
		<details class="pwd" bind:open={pwdOpen}>
			<summary><Icon name="lock" />Changer le mot de passe<Icon name="chev" class="chev" /></summary
			>
			<div class="pwd-body">
				{#if pwdOpen}
					<Field
						label="Mot de passe actuel"
						name="currentPassword"
						icon="lock"
						type="password"
						autocomplete="current-password"
						reveal
						bind:value={currentPassword}
						error={errors.currentPassword}
					/>
					<Field
						label="Nouveau mot de passe"
						name="newPassword"
						icon="lock"
						type="password"
						autocomplete="new-password"
						reveal
						bind:value={newPassword}
						error={errors.newPassword}
					/>
					<Field
						label="Confirmer"
						name="confirm"
						icon="lock"
						type="password"
						autocomplete="new-password"
						bind:value={confirm}
						error={errors.confirm}
					/>
					{#if newPassword}<PasswordRules password={newPassword} />{/if}
				{/if}
			</div>
		</details>
		<button class="btn btn-primary" type="submit" disabled={!dirty || busy}
			><Icon name="check" />Enregistrer les modifications</button
		>
	</form>

	<div class="section-title" style="margin-top:26px">Sagas</div>
	<button
		class="set-switch"
		type="button"
		role="switch"
		aria-checked={sagaEdit}
		disabled={prefBusy}
		onclick={toggleSagaEdit}
	>
		<Icon name="stack" />
		<span class="set-switch-txt">
			<b>Modifier les sagas</b>
			<small
				>Affiche les boutons pour renommer, fusionner, ranger un livre… Tes changements restent
				quand tu désactives.</small
			>
		</span>
		<span class="switch-knob" class:on={sagaEdit}></span>
	</button>

	<button
		class="btn btn-outline-danger"
		type="button"
		style="margin-top:10px"
		onclick={() => (sheet = 'logout')}><Icon name="logout" />Se déconnecter</button
	>
	<button
		class="danger-link"
		type="button"
		style="width:100%"
		onclick={() => ((deletePwd = ''), (sheet = 'delete'))}>Supprimer mon compte</button
	>
</main>

<!-- Récapitulatif avant enregistrement -->
<Sheet
	open={sheet === 'save'}
	label="Enregistrer les modifications ?"
	onclose={() => (sheet = null)}
	confirm
>
	<div class="big-icon"><Icon name="edit" /></div>
	<h3>Enregistrer les modifications ?</h3>
	<p>Vérifie les changements avant de valider.</p>
	<ul class="changes">
		{#if usernameDirty}<li>
				<span>Pseudo</span><b><s>{data.user.username}</s>{username.trim()}</b>
			</li>{/if}
		{#if emailDirty}<li>
				<span>Email</span><b><s>{data.user.email}</s>{email.trim().toLowerCase()}</b>
			</li>{/if}
		{#if pwdDirty}<li><span>Mot de passe</span><b>Modifié</b></li>{/if}
	</ul>
	<div class="sheet-actions">
		<button class="btn btn-ghost" type="button" onclick={() => (sheet = null)}>Annuler</button>
		<button
			class="btn btn-primary"
			type="button"
			disabled={busy}
			onclick={() => profileForm?.requestSubmit()}>Confirmer</button
		>
	</div>
</Sheet>

<!-- Déconnexion -->
<Sheet open={sheet === 'logout'} label="Se déconnecter ?" onclose={() => (sheet = null)} confirm>
	<div class="big-icon danger"><Icon name="logout" /></div>
	<h3>Se déconnecter ?</h3>
	<p>Tu pourras te reconnecter à tout moment avec ton email.</p>
	<form
		method="POST"
		action="/logout"
		class="sheet-actions"
		onsubmit={() => navigator.serviceWorker?.controller?.postMessage('clear-pages')}
	>
		<button class="btn btn-ghost" type="button" onclick={() => (sheet = null)}>Annuler</button>
		<button class="btn btn-danger" type="submit">Se déconnecter</button>
	</form>
</Sheet>

<!-- Suppression du compte -->
<Sheet
	open={sheet === 'delete'}
	label="Supprimer ton compte ?"
	onclose={() => (sheet = null)}
	confirm
>
	<div class="big-icon danger"><Icon name="trash" /></div>
	<h3>Supprimer ton compte ?</h3>
	<p>
		Ta bibliothèque, tes avis, tes citations et ta photo seront définitivement effacés. Cette action
		est irréversible.
	</p>
	<form
		method="POST"
		action="?/delete"
		onsubmit={() => navigator.serviceWorker?.controller?.postMessage('clear-pages')}
		use:enhance={() => {
			busy = true;
			return async ({ update }) => {
				busy = false;
				await update({ reset: false });
			};
		}}
	>
		<Field
			label="Confirme avec ton mot de passe"
			name="password"
			icon="lock"
			type="password"
			autocomplete="current-password"
			reveal
			bind:value={deletePwd}
			error={form?.scope === 'delete' && 'message' in form ? form.message : null}
		/>
		<div class="sheet-actions">
			<button class="btn btn-ghost" type="button" onclick={() => (sheet = null)}>Annuler</button>
			<button class="btn btn-danger" type="submit" disabled={!deletePwd || busy}>Supprimer</button>
		</div>
	</form>
</Sheet>
