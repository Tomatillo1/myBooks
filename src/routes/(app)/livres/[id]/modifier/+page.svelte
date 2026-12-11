<script lang="ts">
	import { resolve } from '$app/paths';
	import ManualBookForm from '$lib/components/ManualBookForm.svelte';
	import Topbar from '$lib/components/Topbar.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head><title>Modifier la fiche · myBooks</title></svelte:head>

<Topbar title="Modifier la fiche" back={resolve(`/livres/${data.initial.id}`)} />
<main class="content">
	<ManualBookForm initial={data.initial} sagas={data.sagas} />
</main>
