<script lang="ts">
	import { afterNavigate, beforeNavigate } from '$app/navigation';
	import { afterListNavigation, rememberScroll } from '$lib/nav-memory.svelte';
	import FinishSheet from '$lib/components/FinishSheet.svelte';
	import NavBar from '$lib/components/NavBar.svelte';
	import Toast from '$lib/components/Toast.svelte';

	let { children, data } = $props();

	// Filtres et position de chaque liste gardés en mémoire jusqu'au relancement / rafraîchissement
	beforeNavigate(({ from }) => {
		if (from) rememberScroll(from.url);
	});
	afterNavigate(({ from, to }) => {
		if (to) afterListNavigation(from?.url ?? null, to.url);
	});
</script>

<div class="screen">
	{@render children()}
	<Toast />
	<NavBar notifications={data.friendRequests + data.newRecos} />
	<FinishSheet />
</div>
