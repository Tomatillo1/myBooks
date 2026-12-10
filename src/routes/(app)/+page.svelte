<script lang="ts">
	import { resolve } from '$app/paths';
	import Icon from '$lib/components/Icon.svelte';
	import OfflineBanner from '$lib/components/OfflineBanner.svelte';

	// Étape 0 : pas encore de livres en base. Les compteurs et sections arrivent à l'étape 1.
	const TABS = [
		{ label: 'Tout', n: 0 },
		{ label: 'À lire', n: 0 },
		{ label: 'En cours', n: 0 },
		{ label: 'Lu', n: 0 },
		{ label: 'Abandonné', n: 0 },
		{ label: 'Possédés', n: 0 },
		{ label: 'Wishlist', n: 0 }
	];
</script>

<svelte:head><title>Bibliothèque · myBooks</title></svelte:head>

<main class="content">
	<OfflineBanner />
	<header class="lib-head">
		<div>
			<h1>Bibliothèque</h1>
			<span class="count">0 livre</span>
		</div>
		<div class="head-actions">
			<a class="ico-btn" href={resolve('/explorer')} aria-label="Rechercher"
				><Icon name="search" /></a
			>
		</div>
	</header>

	<nav class="tabs" aria-label="Mes listes">
		{#each TABS as t, i (t.label)}
			<span class="tab" class:active={i === 0}>{t.label} <small>{t.n}</small></span>
		{/each}
	</nav>

	<div class="empty">
		<div class="big-icon"><Icon name="books" /></div>
		<h3>Ta bibliothèque est vide</h3>
		<p>Ajoute tes premiers livres : scanne leur code-barres ou cherche-les dans le catalogue.</p>
		<div class="start-actions">
			<a class="btn btn-primary" href={resolve('/scanner')}
				><Icon name="barcode" />Scanner un livre</a
			>
			<a class="btn btn-secondary" href={resolve('/explorer')}><Icon name="search" />Rechercher</a>
			<a class="btn btn-link" href={resolve('/profil')}
				><Icon name="import" />Importer depuis Babelio</a
			>
		</div>
	</div>
</main>
