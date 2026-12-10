<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { onMount, untrack } from 'svelte';
	import { formatBooks } from '$lib/domain';
	import { SORT_LABELS, SORTS, VIEWS, type BookSummary, type Entry, type Sort } from '$lib/books';
	import { saveWithUndo } from '$lib/library.svelte';
	import AddSheet from '$lib/components/AddSheet.svelte';
	import BookRow from '$lib/components/BookRow.svelte';
	import BookTile from '$lib/components/BookTile.svelte';
	import Cover from '$lib/components/Cover.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import OfflineBanner from '$lib/components/OfflineBanner.svelte';
	import Sheet from '$lib/components/Sheet.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const DISPLAY_KEY = 'mybooks:affichage';
	let display = $state<'grid' | 'list'>('grid');
	let editing = $state<(BookSummary & Entry) | null>(null);
	let sheet = $state<'sort' | 'filter' | null>(null);
	// Champ de recherche : suit l'adresse, modifiable par la frappe
	let q = $state('');
	/** Dernière recherche envoyée par la frappe : ne pas réécrire le champ pendant qu'on tape. */
	let sentQ: string | null = null;
	$effect(() => {
		const fq = data.mode === 'list' ? data.filters.q : '';
		untrack(() => {
			if (fq !== sentQ) q = fq;
			sentQ = fq;
		});
	});
	let timer: ReturnType<typeof setTimeout> | undefined;

	onMount(() => {
		const d = localStorage.getItem(DISPLAY_KEY);
		if (d === 'grid' || d === 'list') display = d;
	});
	function toggleDisplay() {
		display = display === 'grid' ? 'list' : 'grid';
		localStorage.setItem(DISPLAY_KEY, display);
	}

	const view = $derived(data.mode === 'list' ? data.filters.view : null);
	const viewLabel = $derived(VIEWS.find((v) => v.slug === view)?.label ?? 'Tout');

	function tabHref(slug: string) {
		return slug === 'tous' ? resolve('/') : resolve('/') + `?vue=${slug}`;
	}

	/** Change un paramètre de la liste en gardant les autres. */
	function go(changes: Record<string, string | null>, replace = false) {
		if ('q' in changes) sentQ = changes.q ?? '';
		const u = new URL(page.url);
		for (const [k, v] of Object.entries(changes)) {
			if (v) u.searchParams.set(k, v);
			else u.searchParams.delete(k);
		}
		// eslint-disable-next-line svelte/no-navigation-without-resolve -- chemin résolu + filtres
		goto(resolve('/') + u.search, { keepFocus: true, noScroll: true, replaceState: replace });
	}

	function oninput() {
		clearTimeout(timer);
		timer = setTimeout(() => go({ q: q.trim() || null }, true), 300);
	}

	function sortBy(s: Sort) {
		const cur = data.mode === 'list' ? data.filters : null;
		// Même tri : on inverse l'ordre ; nouveau tri : ordre naturel (récent d'abord, A → Z…)
		const order =
			cur?.sort === s
				? cur.order === 'asc'
					? 'desc'
					: 'asc'
				: s === 'added' || s === 'published' || s === 'pages'
					? 'desc'
					: 'asc';
		sheet = null;
		go({
			sort: s === 'added' && order === 'desc' ? null : s,
			order: order === 'desc' ? null : 'asc'
		});
	}

	function finish(b: BookSummary & Entry) {
		saveWithUndo(b, b, { status: 'LU', owned: b.owned, wishlist: b.wishlist }, () => {});
	}

	const LANGS: Record<string, string> = {
		fr: 'Français',
		en: 'Anglais',
		es: 'Espagnol',
		de: 'Allemand',
		it: 'Italien'
	};
	const daysSince = (d: Date | null) =>
		d ? Math.max(0, Math.round((Date.now() - new Date(d).getTime()) / 86_400_000)) : null;
</script>

<svelte:head><title>{view ? `${viewLabel} · ` : ''}Bibliothèque · myBooks</title></svelte:head>

<main class="content">
	<OfflineBanner />
	<header class="lib-head">
		<div>
			<h1>Bibliothèque</h1>
			<span class="count">{formatBooks(data.counts.tous)}</span>
		</div>
		<div class="head-actions">
			{#if data.mode === 'list'}
				<button
					class="ico-btn"
					type="button"
					aria-label={display === 'grid' ? 'Afficher en liste' : 'Afficher en grille'}
					onclick={toggleDisplay}><Icon name={display === 'grid' ? 'rows' : 'grid'} /></button
				>
			{:else}
				<!-- eslint-disable svelte/no-navigation-without-resolve -- chemin résolu + vue -->
				<a
					class="ico-btn"
					href={resolve('/') + '?vue=tous'}
					aria-label="Chercher dans ma bibliothèque"><Icon name="search" /></a
				>
				<!-- eslint-enable svelte/no-navigation-without-resolve -->
			{/if}
		</div>
	</header>

	<nav class="tabs" aria-label="Mes listes">
		{#each VIEWS as v (v.slug)}
			{@const active = (view ?? 'tous') === v.slug}
			<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- chemin résolu + vue -->
			<a class="tab" class:active href={tabHref(v.slug)} aria-current={active ? 'page' : undefined}
				>{v.label} <small>{data.counts[v.slug]}</small></a
			>
		{/each}
	</nav>

	{#if data.mode === 'home'}
		{#if data.counts.tous === 0}
			<div class="empty">
				<div class="big-icon"><Icon name="books" /></div>
				<h3>Ta bibliothèque est vide</h3>
				<p>
					Ajoute tes premiers livres : scanne leur code-barres ou cherche-les dans le catalogue.
				</p>
				<div class="start-actions">
					<a class="btn btn-primary" href={resolve('/scanner')}
						><Icon name="barcode" />Scanner un livre</a
					>
					<a class="btn btn-secondary" href={resolve('/explorer')}
						><Icon name="search" />Rechercher</a
					>
					<a class="btn btn-link" href={resolve('/profil')}
						><Icon name="import" />Importer depuis Babelio</a
					>
				</div>
			</div>
		{:else}
			{#if data.sections.reading.length}
				<div class="reading">
					{#each data.sections.reading as b, i (b.id)}
						{@const days = daysSince(b.statusChangedAt)}
						<div class="reading-card">
							{#if b.coverUrl}<img src={b.coverUrl} alt="" referrerpolicy="no-referrer" />{/if}
							<div class="reading-body">
								<a href={resolve(`/livres/${b.id}`)}><Cover book={b} width={102} eager /></a>
								<div style="min-width:0">
									<div class="kicker">
										EN COURS{data.sections.reading.length > 1
											? ` · ${i + 1}/${data.sections.reading.length}`
											: ''}
									</div>
									<h3>{b.title}</h3>
									<p>
										{b.authors[0] ?? ''}{days !== null
											? ` · ${days === 0 ? "depuis aujourd'hui" : `depuis ${days} jour${days > 1 ? 's' : ''}`}`
											: ''}
									</p>
									<button class="finish-btn" type="button" onclick={() => finish(b)}
										><Icon name="check" />J’ai fini</button
									>
								</div>
							</div>
						</div>
					{/each}
				</div>
			{/if}

			{#if data.sections.toRead.length}
				<div class="section-head">
					<h2>À lire <small class="count" style="display:inline">{data.counts.alire}</small></h2>
					<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- chemin résolu + vue -->
					<a href={resolve('/') + '?vue=alire'}>Voir tout</a>
				</div>
				<div class="rail">
					{#each data.sections.toRead as b (b.id)}
						<BookTile book={b} width={96} />
					{/each}
				</div>
			{/if}

			<div class="section-head">
				<h2>Ajouts récents</h2>
				<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- chemin résolu + vue -->
				<a href={resolve('/') + '?vue=tous'}>Voir tout</a>
			</div>
			<div class="rail">
				{#each data.sections.recent as b (b.id)}
					<BookTile book={b} entry={b} width={96} />
				{/each}
			</div>

			<div class="soon" style="margin-top:26px">
				<Icon name="folder" />
				<div>
					<b>Mes dossiers · Mes sagas</b>
					<p>Tes dossiers perso et la progression de tes sagas apparaîtront ici.</p>
					<span class="step">Étape 2</span>
				</div>
			</div>
		{/if}
	{:else}
		{@const f = data.filters}
		<div class="list-tools">
			<form
				class="search"
				role="search"
				onsubmit={(e) => {
					e.preventDefault();
					clearTimeout(timer);
					go({ q: q.trim() || null });
				}}
			>
				<Icon name="search" />
				<input
					type="search"
					placeholder="Chercher dans {viewLabel === 'Tout' ? 'ma bibliothèque' : viewLabel}"
					bind:value={q}
					{oninput}
					enterkeyhint="search"
				/>
			</form>
			<button
				class="icon-btn"
				type="button"
				aria-label="Filtrer"
				onclick={() => (sheet = 'filter')}
			>
				<Icon name="sliders" />{#if f.genre || f.lang}<span class="dot-count"
						>{(f.genre ? 1 : 0) + (f.lang ? 1 : 0)}</span
					>{/if}
			</button>
			<button class="icon-btn" type="button" aria-label="Trier" onclick={() => (sheet = 'sort')}
				><Icon name="down" /></button
			>
		</div>
		{#if f.genre || f.lang}
			<div class="active-filters">
				{#if f.genre}<button
						class="select-chip on"
						type="button"
						onclick={() => go({ genre: null })}>{f.genre}<Icon name="x" /></button
					>{/if}
				{#if f.lang}<button class="select-chip on" type="button" onclick={() => go({ lang: null })}
						>{LANGS[f.lang] ?? f.lang}<Icon name="x" /></button
					>{/if}
			</div>
		{/if}
		<p class="list-count">
			{formatBooks(data.items.length)} · tri : {SORT_LABELS[f.sort].toLowerCase()}{f.order === 'asc'
				? ' ↑'
				: ' ↓'}
		</p>

		{#if data.items.length === 0}
			<div class="empty">
				<div class="big-icon"><Icon name={f.q ? 'search' : 'books'} /></div>
				<h3>{f.q ? 'Aucun livre trouvé' : 'Rien ici pour l’instant'}</h3>
				<p>
					{f.q
						? 'Essaie un autre mot : la recherche tolère les fautes, mais pas tout !'
						: 'Ajoute des livres depuis Explorer ou le scanner.'}
				</p>
				{#if !f.q}<a class="btn btn-primary" href={resolve('/explorer')}>Explorer le catalogue</a
					>{/if}
			</div>
		{:else if display === 'grid'}
			<div class="lib-grid">
				{#each data.items as b (b.id)}
					<BookTile book={b} entry={b} caption />
				{/each}
			</div>
		{:else}
			<div>
				{#each data.items as b (b.id)}
					<BookRow book={b} entry={b} onedit={() => (editing = b)} />
				{/each}
			</div>
		{/if}
	{/if}
</main>

<AddSheet
	book={editing}
	entry={editing
		? { status: editing.status, owned: editing.owned, wishlist: editing.wishlist }
		: null}
	onclose={() => (editing = null)}
	onsaved={() => {}}
/>

{#if data.mode === 'list'}
	{@const f = data.filters}
	<Sheet open={sheet === 'sort'} label="Trier" onclose={() => (sheet = null)}>
		<h3 style="font-size:19px;font-weight:700">Trier par</h3>
		<div class="option-list" style="margin-top:6px">
			{#each SORTS as s (s)}
				<button type="button" onclick={() => sortBy(s)}>
					{SORT_LABELS[s]}
					{#if f.sort === s}<span style="color:var(--gold)"
							>{f.order === 'asc' ? 'croissant ↑' : 'décroissant ↓'}</span
						>{/if}
				</button>
			{/each}
		</div>
	</Sheet>
	<Sheet open={sheet === 'filter'} label="Filtrer" onclose={() => (sheet = null)}>
		<h3 style="font-size:19px;font-weight:700">Filtrer</h3>
		<div class="label-row">Genre</div>
		<div class="chips-wrap">
			{#each data.facets.genres as g (g)}
				<button
					type="button"
					class="select-chip"
					class:on={f.genre === g}
					onclick={() => {
						sheet = null;
						go({ genre: f.genre === g ? null : g });
					}}>{g}</button
				>
			{:else}
				<p class="sheet-note" style="margin:0">Aucun genre renseigné pour l’instant.</p>
			{/each}
		</div>
		<div class="label-row">Langue</div>
		<div class="chips-wrap">
			{#each data.facets.langs as l (l)}
				<button
					type="button"
					class="select-chip"
					class:on={f.lang === l}
					onclick={() => {
						sheet = null;
						go({ lang: f.lang === l ? null : l });
					}}>{LANGS[l] ?? l}</button
				>
			{/each}
		</div>
		<p class="sheet-note">
			<Icon name="folder" />Statut, Possédés et Wishlist : utilise les onglets en haut. Dossiers,
			notes et années de lecture arrivent aux prochaines étapes.
		</p>
		{#if f.genre || f.lang}
			<button
				class="btn btn-secondary"
				type="button"
				onclick={() => {
					sheet = null;
					go({ genre: null, lang: null });
				}}>Réinitialiser</button
			>
		{/if}
	</Sheet>
{/if}
