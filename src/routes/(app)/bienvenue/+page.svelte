<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import Icon from '$lib/components/Icon.svelte';
	import { api } from '$lib/reading.svelte';
	import { showToast } from '$lib/toast.svelte';
	import { todayParis } from '$lib/reading';

	/**
	 * Bienvenue (juste après l'inscription) : 3 écrans qu'on fait glisser (défilement natif, pas
	 * d'animation en continu), chacun avec une action facultative. « Passer » à tout moment.
	 */
	let { data } = $props();
	const year = Number(todayParis().slice(0, 4));
	const next = $derived.by(() => {
		const n = page.url.searchParams.get('next');
		return n && n.startsWith('/') && !n.startsWith('//') ? n : '/';
	});

	let track: HTMLDivElement | undefined = $state();
	let step = $state(0);
	const LAST = 2;

	function onScroll() {
		if (track) step = Math.round(track.scrollLeft / track.clientWidth);
	}
	function goStep(i: number) {
		track?.scrollTo({ left: i * track.clientWidth, behavior: 'smooth' });
	}
	function finish(to = next) {
		// eslint-disable-next-line svelte/no-navigation-without-resolve -- chemin interne vérifié
		goto(to, { replaceState: true });
	}

	// Défi de l'année (facultatif)
	const PRESETS = [12, 20, 24, 30, 52];
	let goal = $state<number | null>(null);
	let saving = $state(false);
	async function saveGoal() {
		if (!goal) return goStep(2);
		saving = true;
		try {
			await api('PUT', '/profil/defi', { year, goal });
			showToast({ title: `Défi ${year} : ${goal} livres` });
			goStep(2);
		} catch (x) {
			showToast({ tone: 'error', title: 'Échec de l’enregistrement', sub: (x as Error).message });
		} finally {
			saving = false;
		}
	}
</script>

<svelte:head><title>Bienvenue · myBooks</title></svelte:head>

<div class="welcome">
	<header class="welcome-top">
		<span class="welcome-dots" aria-hidden="true">
			{#each [0, 1, 2] as i (i)}<span class:on={step === i}></span>{/each}
		</span>
		<button class="link-btn" type="button" onclick={() => finish()}>Passer</button>
	</header>

	<div class="welcome-track" bind:this={track} onscroll={onScroll}>
		<section class="welcome-slide">
			<span class="welcome-art"><Icon name="books-fill" /></span>
			<h1>Bienvenue {data.user?.username ?? ''} !</h1>
			<p>
				myBooks garde ta bibliothèque : ce que tu lis, ce que tu as lu, ce que tu possèdes et ce qui
				te fait envie.
			</p>
			<p class="welcome-sub">Tu as un compte Babelio ? Récupère tous tes livres en une fois.</p>
			<div class="welcome-actions">
				<a class="btn btn-primary" href={resolve('/profil/import')}
					><Icon name="import" />Importer depuis Babelio</a
				>
				<button class="btn btn-ghost" type="button" onclick={() => goStep(1)}>Plus tard</button>
			</div>
		</section>

		<section class="welcome-slide">
			<span class="welcome-art"><Icon name="target" /></span>
			<h1>Ton défi {year}</h1>
			<p>Combien de livres veux-tu lire cette année ? Tu pourras le changer depuis ton profil.</p>
			<div class="chips-wrap" style="justify-content:center">
				{#each PRESETS as p (p)}
					<button
						type="button"
						class="select-chip"
						class:on={goal === p}
						onclick={() => (goal = goal === p ? null : p)}>{p} livres</button
					>
				{/each}
			</div>
			<div class="welcome-actions">
				<button class="btn btn-primary" type="button" disabled={!goal || saving} onclick={saveGoal}
					>Valider mon défi</button
				>
				<button class="btn btn-ghost" type="button" onclick={() => goStep(2)}>Pas de défi</button>
			</div>
		</section>

		<section class="welcome-slide">
			<span class="welcome-art"><Icon name="barcode" /></span>
			<h1>Tes premiers livres</h1>
			<p>
				Scanne le code-barres d’un livre que tu as sous la main, ou cherche-le par titre ou par
				auteur.
			</p>
			<div class="welcome-actions">
				<button class="btn btn-primary" type="button" onclick={() => finish('/scanner')}
					><Icon name="barcode" />Scanner un livre</button
				>
				<button class="btn btn-ghost" type="button" onclick={() => finish('/explorer')}
					><Icon name="search" />Chercher un livre</button
				>
				<button class="link-btn" type="button" onclick={() => finish()}>C’est parti</button>
			</div>
		</section>
	</div>

	{#if step < LAST}
		<button
			class="welcome-next"
			type="button"
			aria-label="Écran suivant"
			onclick={() => goStep(step + 1)}><Icon name="chev" /></button
		>
	{/if}
</div>
