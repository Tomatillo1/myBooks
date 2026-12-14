<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import EmptyState from '$lib/components/EmptyState.svelte';
	import { network } from '$lib/online.svelte';

	// Données injoignables (hors ligne ou réseau coupé) : message dédié plutôt que « Oups »
	const offline = $derived(!network.online || page.status === 503);
</script>

<svelte:head><title>{page.status} · myBooks</title></svelte:head>

<div class="screen">
	<main class="content" style="display:grid;place-items:center">
		{#if offline}
			<EmptyState
				title="Pas de connexion"
				text="Cette page n’est pas disponible hors ligne. Ta bibliothèque, elle, reste consultable."
				cta={{ label: 'Retour à ma bibliothèque', href: resolve('/') }}
			/>
		{:else}
			<EmptyState
				title={page.status === 404 ? 'Page introuvable' : 'Oups, une erreur'}
				text={page.status === 404
					? 'Cette page ou ce livre n’existe pas.'
					: 'Quelque chose s’est mal passé. Réessaie dans un instant.'}
				cta={{ label: 'Retour à ma bibliothèque', href: resolve('/') }}
			/>
		{/if}
	</main>
</div>
