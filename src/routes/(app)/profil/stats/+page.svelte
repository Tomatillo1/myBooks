<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { navMemory } from '$lib/nav-memory.svelte';
	import { formatBooks } from '$lib/domain';
	import type { BookSummary } from '$lib/books';
	import BookTile from '$lib/components/BookTile.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import Sheet from '$lib/components/Sheet.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const s = $derived(data.stats);
	// Même choix que sur le profil d'un ami : les 3 dernières années, plus « Depuis toujours »
	const years = $derived([data.current, data.current - 1, data.current - 2]);
	const maxBar = $derived(Math.max(1, ...s.bars.map((b) => b.count)));
	const maxRating = $derived(Math.max(1, ...s.ratings.map((r) => r.count)));
	let bar = $state<{ title: string; books: BookSummary[] } | null>(null);

	function pick(v: string) {
		// eslint-disable-next-line svelte/no-navigation-without-resolve -- même page + année
		goto(resolve('/profil/stats') + (v === String(data.current) ? '' : `?annee=${v}`), {
			replaceState: true,
			noScroll: true
		});
	}

	function back(e: MouseEvent) {
		if (navMemory.inApp && history.length > 1) {
			e.preventDefault();
			history.back();
		}
	}
</script>

<svelte:head><title>Statistiques · myBooks</title></svelte:head>

<main class="content">
	<header class="sub-head">
		<a class="ico-btn" href={resolve('/profil')} aria-label="Retour" onclick={back}
			><Icon name="back" /></a
		>
		<h1>Statistiques</h1>
	</header>
	<div class="year-chips" role="tablist" aria-label="Période">
		{#each years as y (y)}
			<button
				type="button"
				role="tab"
				class="select-chip"
				class:on={s.year === y}
				aria-selected={s.year === y}
				onclick={() => pick(String(y))}>{y}</button
			>
		{/each}
		<button
			type="button"
			role="tab"
			class="select-chip"
			class:on={s.year === null}
			aria-selected={s.year === null}
			onclick={() => pick('tout')}>Depuis toujours</button
		>
	</div>

	{#if !s.count}
		<div class="empty">
			<div class="big-icon"><Icon name="chart" /></div>
			<h3>Pas encore de livre fini {s.year ? `en ${s.year}` : ''}</h3>
			<p>
				Quand tu passes un livre en « Lu » (ou que tu ajoutes une lecture avec une date de fin), il
				compte ici.
			</p>
		</div>
	{:else}
		<div class="stat-grid">
			<div><b>{s.count}</b><span>{s.count > 1 ? 'livres lus' : 'livre lu'}</span></div>
			<div><b>{s.pages.toLocaleString('fr-FR')}</b><span>pages lues</span></div>
			<div>
				<b>{s.avgRating ? s.avgRating.toLocaleString('fr-FR') : '–'}</b><span>note moyenne /5</span>
			</div>
			<div>
				<b>{s.avgDays ?? '–'}</b><span
					>{s.avgDays === 1 ? 'jour' : 'jours'} par livre en moyenne</span
				>
			</div>
		</div>
		{#if s.longest}
			<a class="longest" href={resolve(`/livres/${s.longest.book.id}`)}>
				<Icon name="trophy" />
				<span
					>Le plus long : <b>{s.longest.book.title}</b> · {s.longest.pages.toLocaleString('fr-FR')} pages</span
				>
			</a>
		{/if}

		<div class="section-head">
			<h2>{s.year ? 'Livres lus par mois' : 'Livres lus par année'}</h2>
		</div>
		<div class="bars">
			{#each s.bars as b (b.title)}
				<button
					type="button"
					class="bar"
					disabled={!b.count}
					aria-label="{b.title} : {formatBooks(b.count)}"
					onclick={() => (bar = b)}
				>
					<small>{b.count || ''}</small>
					<span style:height="{(b.count / maxBar) * 100}%"></span>
					<em>{b.label}</em>
				</button>
			{/each}
		</div>
		<p class="sheet-note"><Icon name="chart" />Touche une barre pour voir les livres.</p>

		{#if s.genres.length}
			<div class="section-head"><h2>Genres les plus lus</h2></div>
			<div class="hbars">
				{#each s.genres as g (g.name)}
					<div class="hbar">
						<span class="hbar-name">{g.name}</span>
						<span class="hbar-track"
							><span style:width="{(g.count / s.genres[0].count) * 100}%"></span></span
						>
						<b>{g.count}</b>
					</div>
				{/each}
			</div>
		{/if}

		<div class="section-head"><h2>Auteurs les plus lus</h2></div>
		<div class="hbars">
			{#each s.authors as a (a.name)}
				<div class="hbar">
					<span class="hbar-name">{a.name}</span>
					<span class="hbar-track"
						><span style:width="{(a.count / s.authors[0].count) * 100}%"></span></span
					>
					<b>{a.count}</b>
				</div>
			{/each}
		</div>

		<div class="section-head"><h2>Mes notes</h2></div>
		<div class="hbars">
			{#each s.ratings as r (r.stars)}
				<div class="hbar">
					<span class="hbar-name stars-label">{'★'.repeat(r.stars)}</span>
					<span class="hbar-track"><span style:width="{(r.count / maxRating) * 100}%"></span></span>
					<b>{r.count}</b>
				</div>
			{/each}
		</div>
		<p class="sheet-note">
			<Icon name="star-half" />Une note en demi-étoile compte avec l’étoile du dessous (4,5 → 4).
		</p>
	{/if}
</main>

<Sheet open={!!bar} label={bar?.title ?? ''} onclose={() => (bar = null)}>
	{#if bar}
		<h3 class="sheet-title">{bar.title} · {formatBooks(bar.books.length)}</h3>
		<div class="lib-grid" style="margin-top:12px">
			{#each bar.books as b, i (b.id + i)}
				<BookTile book={b} caption />
			{/each}
		</div>
	{/if}
</Sheet>
