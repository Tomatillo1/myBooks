<script lang="ts">
	import { resolve } from '$app/paths';
	import ManualBookForm from '$lib/components/ManualBookForm.svelte';
	import Topbar from '$lib/components/Topbar.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head><title>Ajouter un livre · myBooks</title></svelte:head>

<Topbar
	title="Ajouter à la main"
	back={data.fromScanner ? resolve('/scanner') : resolve('/explorer')}
/>
<main class="content">
	<p class="manual-intro">
		Pour un livre introuvable dans la recherche. Seuls le <b>titre</b> et l’<b>auteur</b> sont obligatoires.
	</p>
	<ManualBookForm initial={data.initial} sagas={data.sagas} fromScanner={data.fromScanner} />
</main>
