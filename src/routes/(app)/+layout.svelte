<script lang="ts">
	import { afterNavigate, beforeNavigate, onNavigate } from '$app/navigation';
	import { afterListNavigation, rememberScroll } from '$lib/nav-memory.svelte';
	import { network } from '$lib/online.svelte';
	import { showToast } from '$lib/toast.svelte';
	import FinishSheet from '$lib/components/FinishSheet.svelte';
	import NavBar from '$lib/components/NavBar.svelte';
	import OfflineBanner from '$lib/components/OfflineBanner.svelte';
	import PullToRefresh from '$lib/components/PullToRefresh.svelte';
	import Toast from '$lib/components/Toast.svelte';

	let { children, data } = $props();

	// Filtres et position de chaque liste gardés en mémoire jusqu'au relancement / rafraîchissement
	beforeNavigate(({ from }) => {
		if (from) rememberScroll(from.url);
	});
	afterNavigate(({ from, to }) => {
		if (to) afterListNavigation(from?.url ?? null, to.url);
	});

	/**
	 * Transitions légères entre pages (View Transitions : le navigateur fait un fondu de deux
	 * captures, rien ne tourne en continu). La couverture touchée « vole » jusqu'à la fiche.
	 * Pas d'animation si « Réduire les animations » est activé, ni quand seuls les filtres changent.
	 */
	let flying: HTMLElement | null = null;
	$effect(() => {
		const pick = (e: Event) => {
			const a = (e.target as Element | null)?.closest?.('a[href^="/livres/"]');
			const cover = a?.querySelector<HTMLElement>('.cover');
			if (!cover || !document.startViewTransition) return;
			if (flying) flying.style.viewTransitionName = '';
			cover.style.viewTransitionName = 'book-cover';
			document.documentElement.classList.add('vt-pick'); // une seule couverture « nommée »
			flying = cover;
		};
		document.addEventListener('click', pick, true);
		return () => document.removeEventListener('click', pick, true);
	});
	onNavigate((nav) => {
		const clear = () => {
			if (flying) flying.style.viewTransitionName = '';
			flying = null;
			document.documentElement.classList.remove('vt-pick');
		};
		if (
			!document.startViewTransition ||
			matchMedia('(prefers-reduced-motion: reduce)').matches ||
			nav.from?.url.pathname === nav.to?.url.pathname ||
			nav.willUnload
		) {
			clear();
			return;
		}
		document.documentElement.dataset.nav = nav.type === 'popstate' ? 'back' : 'forward';
		return new Promise((done) => {
			const t = document.startViewTransition(async () => {
				done();
				await nav.complete;
				clear();
			});
			t.finished.finally(clear);
		});
	});

	/**
	 * Hors ligne : tout se consulte, mais ce qui a besoin d'internet (ajouter, modifier, Explorer,
	 * Scanner, Amis) est grisé, et un toucher l'explique au lieu d'échouer.
	 */
	const NEEDS_NET = [
		'.navbar a[href="/explorer"]',
		'.navbar a[href="/scanner"]',
		'.navbar a[href="/amis"]',
		'.plus-btn',
		'.pill-btn',
		'.round-edit',
		'.toggle-tile',
		'.finish-btn',
		'.saga-btn',
		'.head-link',
		'.head-edit',
		'.saga-edit-btn',
		'.saga-badge.ghost',
		'.write-card',
		'.review-card',
		'button.quote-card',
		'.folder-tile.new',
		'.avatar-edit',
		'.challenge-card',
		'.add-books',
		'.option-list [data-net]',
		'button[type="submit"]',
		'.sheet .btn-primary',
		'.btn-danger'
	].join(', ');
	$effect(() => {
		document.documentElement.classList.toggle('is-offline', !network.online);
		if (network.online) return;
		const block = (e: Event) => {
			const el = (e.target as Element | null)?.closest?.(NEEDS_NET);
			if (!el) return;
			e.preventDefault();
			e.stopPropagation();
			showToast({
				title: 'Pas de connexion',
				sub: 'Cette action a besoin d’internet',
				tone: 'offline'
			});
		};
		document.addEventListener('click', block, true);
		return () => document.removeEventListener('click', block, true);
	});

	/** Copie hors ligne de ma bibliothèque : au plus toutes les 12 h, quelques secondes après l'ouverture. */
	const WARM_KEY = 'mybooks:hors-ligne';
	$effect(() => {
		if (!navigator.serviceWorker) return;
		const onMsg = (e: MessageEvent) => {
			if (e.data?.type === 'warm-done' && e.data.ok)
				localStorage.setItem(WARM_KEY, String(Date.now()));
		};
		navigator.serviceWorker.addEventListener('message', onMsg);
		const timer = setTimeout(async () => {
			const last = Number(localStorage.getItem(WARM_KEY) ?? 0);
			const sw = navigator.serviceWorker.controller;
			if (!navigator.onLine || !sw || Date.now() - last < 12 * 3600 * 1000) return;
			try {
				const plan = await (await fetch('/hors-ligne')).json();
				sw.postMessage({ type: 'warm', ...plan });
			} catch {
				/* réessayé à la prochaine ouverture */
			}
		}, 5000);
		return () => {
			clearTimeout(timer);
			navigator.serviceWorker.removeEventListener('message', onMsg);
		};
	});
</script>

<div class="screen">
	<OfflineBanner />
	{@render children()}
	<Toast />
	<NavBar notifications={data.friendRequests + data.newRecos} />
	<FinishSheet />
	<PullToRefresh />
</div>
