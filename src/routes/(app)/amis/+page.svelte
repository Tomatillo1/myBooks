<script lang="ts">
	import Icon from '$lib/components/Icon.svelte';
</script>

<svelte:head><title>Amis · myBooks</title></svelte:head>

<main class="content">
	<header class="lib-head"><h1>Amis</h1></header>
	<nav class="tabs" aria-label="Amis">
		<span class="tab active">Fil</span>
		<span class="tab">Amis</span>
		<span class="tab">Recommandations</span>
	</nav>
	<div class="soon">
		<Icon name="users" />
		<div>
			<b>Les amis arrivent bientôt</b>
			<p>
				Demandes d’ami, fil d’activité, recommandations et livres en commun. Ton profil reste privé
				par défaut.
			</p>
			<span class="step">Étape 6</span>
		</div>
	</div>
</main>
