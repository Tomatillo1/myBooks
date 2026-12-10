<script lang="ts">
	import Icon from '$lib/components/Icon.svelte';
</script>

<svelte:head><title>Explorer · myBooks</title></svelte:head>

<main class="content">
	<header class="lib-head"><h1>Explorer</h1></header>
	<div class="search" style="margin-top:14px">
		<Icon name="search" />
		<input type="search" placeholder="Titre, auteur, ISBN…" disabled />
	</div>
	<div class="soon">
		<Icon name="books" />
		<div>
			<b>Le catalogue arrive bientôt</b>
			<p>
				Recherche tolérante aux fautes dans Google Books, résultats en liste et ajout en un geste
				avec le bouton « + ».
			</p>
			<span class="step">Étape 1</span>
		</div>
	</div>
</main>
