<script lang="ts">
	import './layout.css';
	import IconSprite from '$lib/components/IconSprite.svelte';
	import { beforeNavigate } from '$app/navigation';
	import { onMount } from 'svelte';

	let { children } = $props();

	// Hors ligne, une navigation interne ne chargerait que les données de la page (__data.json),
	// rarement en cache. On force un chargement complet : le service worker sert alors la page
	// enregistrée, ou la page « Pas disponible hors ligne ».
	beforeNavigate((nav) => {
		if (navigator.onLine || !nav.to || nav.willUnload || nav.type === 'form') return;
		if (nav.to.url.origin !== location.origin) return;
		nav.cancel();
		location.assign(nav.to.url.href);
	});

	// iOS ignore user-scalable=no : on bloque le pincement (gestes propriétaires de Safari).
	onMount(() => {
		const block = (e: Event) => e.preventDefault();
		const events = ['gesturestart', 'gesturechange', 'gestureend'];
		for (const ev of events) document.addEventListener(ev, block, { passive: false });
		return () => {
			for (const ev of events) document.removeEventListener(ev, block);
		};
	});
</script>

<IconSprite />
{@render children()}
