<script lang="ts">
	import './layout.css';
	import IconSprite from '$lib/components/IconSprite.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import { onMount } from 'svelte';

	let { children } = $props();

	// Hors ligne, les navigations restent dans l'appli : le service worker sert les données
	// gardées (pages de la bibliothèque, fiches de mes livres), sinon la page « Pas de connexion ».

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

<!-- Téléphone à l'horizontale : myBooks s'utilise à la verticale (iOS ignore l'orientation du manifest) -->
<div class="rotate-hint" aria-hidden="true">
	<span class="rotate-phone"><Icon name="book-open" /></span>
	<b>Tourne ton téléphone</b>
	<p>myBooks s’utilise à la verticale.</p>
</div>
