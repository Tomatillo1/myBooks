<script lang="ts">
	import { toIsbn13 } from '$lib/isbn';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { onMount, untrack } from 'svelte';
	import type { BookSummary, Entry } from '$lib/books';
	import AddSheet from '$lib/components/AddSheet.svelte';
	import BookRow from '$lib/components/BookRow.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import OfflineBanner from '$lib/components/OfflineBanner.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const RECENT_KEY = 'mybooks:recherches';
	const TYPE_LABELS = { all: 'Titre & auteur', title: 'Titre', author: 'Auteur', isbn: 'ISBN' };
	const SORT_LABELS = { relevance: 'Pertinence', newest: 'Plus récents' };

	let q = $state('');
	let tab = $state<'books' | 'authors'>('books');
	let items = $state<BookSummary[]>([]);
	let entries = $state<Record<string, Entry>>({});
	let loadingMore = $state(false);
	let editing = $state<BookSummary | null>(null);
	let recent = $state<string[]>([]);
	let timer: ReturnType<typeof setTimeout> | undefined;

	type Loaded = Awaited<NonNullable<PageProps['data']['result']>>;
	let result = $state<Loaded | null>(null);
	let pending = $state(false);
	let failed = $state(false);
	/** Dernière requête envoyée par la frappe : ne pas réécrire le champ pendant qu'on tape. */
	let sentQ: string | null = null;

	// Résultats serveur (arrivent après l'affichage) → état local, complété par « Afficher 20 de plus »
	$effect(() => {
		const d = data;
		untrack(() => {
			if (d.params.q !== sentQ) q = d.params.q;
			sentQ = d.params.q;
			failed = false;
			if (!d.result) {
				result = null;
				items = [];
				pending = false;
				return;
			}
			pending = true;
			const p = d.result;
			p.then((r) => {
				if (data.result !== p) return; // une recherche plus récente a pris le relais
				result = r;
				items = r.items;
				entries = { ...r.entries };
				tab = 'books';
				pending = false;
			}).catch(() => {
				if (data.result !== p) return;
				pending = false;
				failed = true;
			});
		});
	});

	onMount(() => {
		try {
			recent = JSON.parse(localStorage.getItem(RECENT_KEY) ?? '[]');
		} catch {
			recent = [];
		}
	});

	function remember(text: string) {
		const t = text.trim();
		if (!t || typeof localStorage === 'undefined') return;
		let list: string[] = [];
		try {
			list = JSON.parse(localStorage.getItem(RECENT_KEY) ?? '[]');
		} catch {
			list = [];
		}
		recent = [t, ...list.filter((r) => r.toLowerCase() !== t.toLowerCase())].slice(0, 6);
		localStorage.setItem(RECENT_KEY, JSON.stringify(recent));
	}
	function forget(text: string) {
		recent = recent.filter((r) => r !== text);
		localStorage.setItem(RECENT_KEY, JSON.stringify(recent));
	}

	/** Met à jour l'adresse : le serveur relance la recherche. */
	function go(changes: Record<string, string>, replace = false) {
		if ('q' in changes) sentQ = changes.q;
		const u = new URL(page.url);
		for (const [k, v] of Object.entries(changes)) {
			if (v) u.searchParams.set(k, v);
			else u.searchParams.delete(k);
		}
		// eslint-disable-next-line svelte/no-navigation-without-resolve -- chemin résolu + paramètres de recherche
		goto(resolve('/explorer') + u.search, {
			keepFocus: true,
			noScroll: replace,
			replaceState: replace
		});
	}

	function oninput() {
		clearTimeout(timer);
		timer = setTimeout(() => {
			const t = q.trim();
			if (t.length >= 2 || !t) go({ q: t }, true);
		}, 450);
	}

	async function more() {
		if (!result) return;
		loadingMore = true;
		const u = new URLSearchParams({
			q: result.query,
			type: data.params.type,
			lang: data.params.lang,
			sort: data.params.sort,
			src: result.source,
			start: String(items.length)
		});
		try {
			const r = await fetch(`/explorer/plus?${u}`);
			if (r.ok) {
				const d = (await r.json()) as { items: BookSummary[]; entries: Record<string, Entry> };
				const seen = new Set(items.map((b) => b.id));
				items = [...items, ...d.items.filter((b) => !seen.has(b.id))];
				entries = { ...entries, ...d.entries };
			}
		} finally {
			loadingMore = false;
		}
	}

	const total = $derived(result?.total ?? 0);
	const canMore = $derived(
		!!result && items.length < total && items.length < data.max && items.length % 20 === 0
	);
	const authors = $derived.by(() => {
		const m: Record<string, number> = {};
		for (const b of items) for (const a of b.authors) m[a] = (m[a] ?? 0) + 1;
		return Object.entries(m).sort((a, b) => b[1] - a[1]);
	});

	/** « Ajouter à la main » pré-rempli avec la recherche (ISBN ou titre). */
	const manualHref = $derived.by(() => {
		const q = (data.params.q ?? '').trim();
		const isbn = toIsbn13(q);
		const qs = isbn ? `?isbn=${isbn}` : q ? `?titre=${encodeURIComponent(q)}` : '';
		return resolve('/livres/nouveau') + qs;
	});
</script>

<svelte:head><title>Explorer · myBooks</title></svelte:head>

<main class="content">
	<OfflineBanner />
	<header class="lib-head"><h1>Explorer</h1></header>

	<form
		class="search-line"
		role="search"
		style="margin-top:8px"
		onsubmit={(e) => {
			e.preventDefault();
			clearTimeout(timer);
			remember(q);
			go({ q: q.trim() });
			(document.activeElement as HTMLElement | null)?.blur(); // ferme le clavier
		}}
	>
		<Icon name="search" />
		<input
			type="search"
			name="q"
			placeholder="Titre, auteur, ISBN…"
			autocomplete="off"
			enterkeyhint="search"
			bind:value={q}
			{oninput}
		/>
		{#if q}<button
				type="button"
				aria-label="Effacer"
				onclick={() => {
					q = '';
					go({ q: '' });
				}}><Icon name="x-circle" /></button
			>{/if}
		<span class="sep"></span>
		<a class="scan" href={resolve('/scanner')} aria-label="Scanner un code-barres"
			><Icon name="barcode" /></a
		>
	</form>

	{#if !data.params.q}
		{#if recent.length}
			<div class="label-row" style="margin-top:22px">Recherches récentes</div>
			{#each recent as r (r)}
				<div class="recent-row">
					<Icon name="search" />
					<button
						type="button"
						style="flex:1;text-align:left"
						onclick={() => {
							q = r;
							go({ q: r });
						}}>{r}</button
					>
					<button type="button" aria-label="Oublier cette recherche" onclick={() => forget(r)}
						><Icon name="x" /></button
					>
				</div>
			{/each}
		{/if}
		<div class="soon" style="margin-top:22px">
			<Icon name="users" />
			<div>
				<b>Recommandés par tes amis · Ils lisent en ce moment</b>
				<p>Les suggestions de tes amis apparaîtront ici.</p>
				<span class="step">Étape 6</span>
			</div>
		</div>
	{:else if data.result}
		<p class="corrected">
			{#if pending}<span class="searching">Recherche…</span>
			{:else if failed}Le catalogue ne répond pas, réessaie dans un instant.
			{:else if result}{#if result.corrected}Corrigé en <b>{result.corrected}</b
					>&nbsp;·&nbsp;{/if}{total > 0
					? `${total.toLocaleString('fr-FR')} livre${total > 1 ? 's' : ''}`
					: 'Aucun livre'}{/if}
		</p>

		<nav class="tabs" aria-label="Type de résultats">
			<button
				type="button"
				class="tab"
				class:active={tab === 'books'}
				onclick={() => (tab = 'books')}>Livres</button
			>
			<button
				type="button"
				class="tab"
				class:active={tab === 'authors'}
				onclick={() => (tab = 'authors')}>Auteurs <small>{authors.length}</small></button
			>
		</nav>

		<div class="chip-row">
			<label class="select-chip" class:on={data.params.lang === 'fr'}>
				{data.params.lang === 'fr' ? 'Français' : 'Toutes langues'}<Icon name="down" />
				<select
					aria-label="Langue"
					value={data.params.lang}
					onchange={(e) => go({ lang: e.currentTarget.value })}
				>
					<option value="fr">Français</option>
					<option value="all">Toutes langues</option>
				</select>
			</label>
			<label class="select-chip" class:on={data.params.type !== 'all'}>
				{TYPE_LABELS[data.params.type]}<Icon name="down" />
				<select
					aria-label="Chercher dans"
					value={data.params.type}
					onchange={(e) => go({ type: e.currentTarget.value })}
				>
					{#each Object.entries(TYPE_LABELS) as [v, l] (v)}<option value={v}>{l}</option>{/each}
				</select>
			</label>
			<label class="select-chip" class:on={data.params.sort !== 'relevance'}>
				{SORT_LABELS[data.params.sort]}<Icon name="down" />
				<select
					aria-label="Trier"
					value={data.params.sort}
					onchange={(e) => go({ sort: e.currentTarget.value })}
				>
					{#each Object.entries(SORT_LABELS) as [v, l] (v)}<option value={v}>{l}</option>{/each}
				</select>
			</label>
		</div>

		{#if tab === 'books'}
			{#if pending && !items.length}
				<div style="margin-top:6px" aria-hidden="true">
					{#each [0, 1, 2, 3, 4, 5] as i (i)}
						<div class="book-row skeleton-row"><span></span><span></span></div>
					{/each}
				</div>
			{:else if items.length}
				<div style="margin-top:6px" class:stale={pending}>
					{#each items as book (book.id)}
						<BookRow {book} entry={entries[book.id] ?? null} onedit={() => (editing = book)} />
					{/each}
				</div>
				<div class="results-foot">
					{items.length} sur {total.toLocaleString('fr-FR')} résultats
					{#if canMore}
						<button class="btn btn-secondary" type="button" disabled={loadingMore} onclick={more}
							>{loadingMore ? 'Chargement…' : 'Afficher 20 de plus'}</button
						>
					{:else if items.length >= data.max && total > items.length}
						<p style="margin-top:8px">
							Affine ta recherche (titre exact, auteur, ISBN) pour aller plus loin.
						</p>
					{/if}
					<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- route résolue + requête -->
					<a class="manual-link" href={manualHref}
						>Tu ne le trouves pas ? <b>Ajoute-le à la main</b></a
					>
				</div>
			{:else if !failed}
				<div class="empty">
					<div class="big-icon"><Icon name="search" /></div>
					<h3>On ne trouve pas ce livre</h3>
					<p>
						Vérifie l’orthographe ou cherche par auteur ou par ISBN. Sinon, ajoute-le à la main.
					</p>
					<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- route résolue + requête -->
					<a class="btn btn-primary" style="margin-top:14px" href={manualHref}
						><Icon name="plus" />L’ajouter à la main</a
					>
				</div>
			{/if}
		{:else}
			<div style="margin-top:6px">
				{#each authors as [name, n] (name)}
					<button
						type="button"
						class="recent-row"
						onclick={() => {
							q = name;
							go({ q: name, type: 'author' });
						}}
					>
						<span class="author-dot">{name[0]}</span>
						<span>{name}</span>
						<small style="color:var(--text-muted)">{n} livre{n > 1 ? 's' : ''}</small>
						<Icon name="chev" />
					</button>
				{/each}
			</div>
		{/if}
	{/if}
</main>

<AddSheet
	refresh={false}
	book={editing}
	entry={editing ? (entries[editing.id] ?? null) : null}
	onclose={() => (editing = null)}
	onsaved={(id, e) => {
		const next = { ...entries };
		if (e) next[id] = e;
		else delete next[id];
		entries = next;
	}}
/>
