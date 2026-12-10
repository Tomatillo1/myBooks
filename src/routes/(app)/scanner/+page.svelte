<script lang="ts">
	import { resolve } from '$app/paths';
	import Icon from '$lib/components/Icon.svelte';
	import Topbar from '$lib/components/Topbar.svelte';
</script>

<svelte:head><title>Scanner · myBooks</title></svelte:head>

<Topbar title="Scanner" back={resolve('/')} />
<main class="content">
	<div class="soon">
		<Icon name="barcode" />
		<div>
			<b>Le scanner arrive bientôt</b>
			<p>
				Vise le code-barres au dos d’un livre pour l’ajouter, un par un ou en série pour remplir ta
				bibliothèque d’un coup.
			</p>
			<span class="step">Étape 4</span>
		</div>
	</div>
</main>
