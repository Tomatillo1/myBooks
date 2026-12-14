<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { onMount, untrack } from 'svelte';
	import { formatBooks } from '$lib/domain';
	import {
		SORT_LABELS,
		SORTS,
		STATUSES,
		STATUS_META,
		VIEWS,
		type BookSummary,
		type Display,
		type Entry,
		type FolderSummary,
		type ListFilters,
		type ShelfBy,
		type Sort
	} from '$lib/books';
	import AddSheet from './AddSheet.svelte';
	import BookRow from './BookRow.svelte';
	import BookTile from './BookTile.svelte';
	import Icon from './Icon.svelte';
	import Sheet from './Sheet.svelte';

	type Item = BookSummary & Entry & { saga?: { name: string; position: number | null } | null };
	type Props = {
		items: Item[];
		filters: ListFilters;
		facets: { genres: string[]; langs: string[]; years?: number[] };
		/** Page d'un dossier : statut dans les filtres, pas de filtre « dossier » */
		inFolder?: boolean;
		placeholder: string;
		/** Bibliothèque d'un ami : lecture seule (pas de feuille d'ajout) */
		readonly?: boolean;
	};
	let {
		items,
		filters: f,
		facets,
		inFolder = false,
		placeholder,
		readonly = false
	}: Props = $props();

	const DISPLAY_KEY = 'mybooks:affichage';
	const SHELF_KEY = 'mybooks:etagere';
	const DISPLAYS: Display[] = ['grid', 'list', 'shelf'];
	const DISPLAY_META: Record<Display, { icon: string; label: string }> = {
		grid: { icon: 'grid', label: 'Grille' },
		list: { icon: 'rows', label: 'Liste' },
		shelf: { icon: 'shelf', label: 'Étagère' }
	};
	const LANGS: Record<string, string> = {
		fr: 'Français',
		en: 'Anglais',
		es: 'Espagnol',
		de: 'Allemand',
		it: 'Italien'
	};

	// Listes longues (ex. 400 livres importés) : affichage par paquets pendant le défilement
	const CHUNK = 40;
	let limit = $state(CHUNK);
	$effect(() => {
		void items;
		limit = CHUNK;
	});
	const visible = $derived(items.slice(0, limit));
	/** Sentinelle en bas de liste : charge le paquet suivant un peu avant d'y arriver. */
	function more(node: HTMLElement) {
		const io = new IntersectionObserver(
			(e) => {
				if (e.some((x) => x.isIntersecting)) limit += CHUNK;
			},
			{ rootMargin: '800px 0px' }
		);
		io.observe(node);
		return { destroy: () => io.disconnect() };
	}

	let display = $state<Display>('grid');
	let shelfBy = $state<ShelfBy>('author');
	let editing = $state<Item | null>(null);
	let sheet = $state<'sort' | 'filter' | null>(null);
	let q = $state('');
	let timer: ReturnType<typeof setTimeout> | undefined;
	/** Dernière recherche envoyée par la frappe : ne pas réécrire le champ pendant qu'on tape. */
	let sentQ: string | null = null;

	$effect(() => {
		const fq = f.q;
		untrack(() => {
			if (fq !== sentQ) q = fq;
			sentQ = fq;
		});
	});

	onMount(() => {
		const d = localStorage.getItem(DISPLAY_KEY) as Display | null;
		if (d && DISPLAYS.includes(d)) display = d;
		const s = localStorage.getItem(SHELF_KEY);
		if (s === 'author' || s === 'saga') shelfBy = s;
	});
	function nextDisplay() {
		display = DISPLAYS[(DISPLAYS.indexOf(display) + 1) % DISPLAYS.length];
		localStorage.setItem(DISPLAY_KEY, display);
	}
	function setShelf(by: ShelfBy) {
		shelfBy = by;
		display = 'shelf';
		localStorage.setItem(SHELF_KEY, by);
		localStorage.setItem(DISPLAY_KEY, 'shelf');
		sheet = null;
	}

	const folders = $derived((page.data.folders ?? []) as FolderSummary[]);
	const folderName = (id: string) => folders.find((x) => x.id === id)?.name ?? 'Dossier';

	/** Change un paramètre de la liste en gardant les autres. */
	function go(changes: Record<string, string | null>, replace = false) {
		if ('q' in changes) sentQ = changes.q ?? '';
		const u = new URL(page.url);
		for (const [k, v] of Object.entries(changes)) {
			if (v) u.searchParams.set(k, v);
			else u.searchParams.delete(k);
		}
		// eslint-disable-next-line svelte/no-navigation-without-resolve -- même page + filtres
		goto(u.pathname + u.search, { keepFocus: true, noScroll: true, replaceState: replace });
	}

	function oninput() {
		clearTimeout(timer);
		timer = setTimeout(() => go({ q: q.trim() || null }, true), 300);
	}

	function sortBy(s: Sort) {
		// Même tri : on inverse l'ordre ; nouveau tri : ordre naturel (récent d'abord, A → Z…)
		const order =
			f.sort === s
				? f.order === 'asc'
					? 'desc'
					: 'asc'
				: s === 'added' || s === 'published' || s === 'pages' || s === 'rating' || s === 'finished'
					? 'desc'
					: 'asc';
		sheet = null;
		go({
			sort: s === 'added' && order === 'desc' ? null : s,
			order: order === 'desc' ? null : 'asc'
		});
	}

	const statusView = $derived(inFolder && f.view !== 'tous' ? f.view : null);
	const activeCount = $derived(
		(f.genre ? 1 : 0) +
			(f.lang ? 1 : 0) +
			(f.note ? 1 : 0) +
			(f.annee ? 1 : 0) +
			(!inFolder && f.folder ? 1 : 0) +
			(statusView ? 1 : 0)
	);

	/** Étagère : groupes par auteur (nom de famille) ou par saga (ordre des tomes). */
	const shelves = $derived.by(() => {
		const groups: Record<string, Item[]> = {};
		for (const b of items) {
			const key = shelfBy === 'saga' ? (b.saga?.name ?? '') : (b.authors[0] ?? 'Auteur inconnu');
			(groups[key] ??= []).push(b);
		}
		const surname = (a: string) => a.split(' ').at(-1)?.toLowerCase() ?? '';
		const entries = Object.entries(groups).sort(([a], [b]) => {
			if (!a) return 1; // « Hors saga » à la fin
			if (!b) return -1;
			return shelfBy === 'saga'
				? a.localeCompare(b, 'fr')
				: surname(a).localeCompare(surname(b), 'fr');
		});
		if (shelfBy === 'saga')
			for (const [, l] of entries)
				l.sort((x, y) => (x.saga?.position ?? 999) - (y.saga?.position ?? 999));
		return entries.map(([k, l]) => ({ name: k || 'Hors saga', items: l }));
	});
</script>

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
		<input type="search" {placeholder} bind:value={q} {oninput} enterkeyhint="search" />
	</form>
	<button class="icon-btn" type="button" aria-label="Filtrer" onclick={() => (sheet = 'filter')}>
		<Icon name="sliders" />{#if activeCount}<span class="dot-count">{activeCount}</span>{/if}
	</button>
	<button class="icon-btn" type="button" aria-label="Trier" onclick={() => (sheet = 'sort')}
		><Icon name="down" /></button
	>
	<button
		class="icon-btn"
		type="button"
		aria-label="Affichage : {DISPLAY_META[display].label} (changer)"
		onclick={nextDisplay}><Icon name={DISPLAY_META[display].icon} /></button
	>
</div>
{#if activeCount}
	<div class="active-filters">
		{#if statusView}<button class="select-chip on" type="button" onclick={() => go({ vue: null })}
				>{VIEWS.find((v) => v.slug === statusView)?.label}<Icon name="x" /></button
			>{/if}
		{#if !inFolder && f.folder}<button
				class="select-chip on"
				type="button"
				onclick={() => go({ dossier: null })}>{folderName(f.folder)}<Icon name="x" /></button
			>{/if}
		{#if f.genre}<button class="select-chip on" type="button" onclick={() => go({ genre: null })}
				>{f.genre}<Icon name="x" /></button
			>{/if}
		{#if f.lang}<button class="select-chip on" type="button" onclick={() => go({ lang: null })}
				>{LANGS[f.lang] ?? f.lang}<Icon name="x" /></button
			>{/if}
		{#if f.note}<button class="select-chip on" type="button" onclick={() => go({ note: null })}
				>{f.note}★ et plus<Icon name="x" /></button
			>{/if}
		{#if f.annee}<button class="select-chip on" type="button" onclick={() => go({ annee: null })}
				>Lu en {f.annee}<Icon name="x" /></button
			>{/if}
	</div>
{/if}
<p class="list-count">
	{formatBooks(items.length)} · {display === 'shelf'
		? `étagère par ${shelfBy === 'saga' ? 'saga' : 'auteur'}`
		: `tri : ${SORT_LABELS[f.sort].toLowerCase()}${f.order === 'asc' ? ' ↑' : ' ↓'}`}
</p>

{#if items.length === 0}
	<div class="empty">
		<div class="big-icon"><Icon name={f.q ? 'search' : 'books'} /></div>
		<h3>{f.q ? 'Aucun livre trouvé' : 'Rien ici pour l’instant'}</h3>
		<p>
			{f.q
				? 'Essaie un autre mot : la recherche tolère les fautes, mais pas tout !'
				: readonly
					? 'Aucun livre ici pour l’instant.'
					: inFolder
						? 'Ajoute des livres à ce dossier depuis Explorer ou la fiche d’un livre.'
						: 'Ajoute des livres depuis Explorer ou le scanner.'}
		</p>
		{#if !f.q && !readonly}<a class="btn btn-primary" href={resolve('/explorer')}
				>Explorer le catalogue</a
			>{/if}
	</div>
{:else if display === 'grid'}
	<div class="lib-grid">
		{#each visible as b (b.id)}
			<BookTile book={b} entry={b} caption />
		{/each}
	</div>
{:else if display === 'list'}
	<div>
		{#each visible as b (b.id)}
			<BookRow book={b} entry={b} onedit={readonly ? undefined : () => (editing = b)} />
		{/each}
	</div>
{:else}
	{#each shelves.slice(0, Math.ceil(limit / 8)) as s (s.name)}
		<div class="shelf-group">
			<h3>{s.name} <small>{s.items.length}</small></h3>
			<div class="shelf-row">
				{#each s.items as b (b.id)}
					<BookTile book={b} entry={b} width={74} />
				{/each}
			</div>
		</div>
	{/each}
{/if}
{#if limit < items.length && (display !== 'shelf' || Math.ceil(limit / 8) < shelves.length)}
	{#key limit}<div class="list-more" use:more></div>{/key}
{/if}

<AddSheet
	book={readonly ? null : editing}
	entry={editing
		? {
				status: editing.status,
				owned: editing.owned,
				wishlist: editing.wishlist,
				folders: editing.folders
			}
		: null}
	onclose={() => (editing = null)}
	onsaved={() => {}}
/>

<Sheet open={sheet === 'sort'} label="Trier" onclose={() => (sheet = null)}>
	<h3 class="sheet-title">Trier par</h3>
	<div class="option-list" style="margin-top:6px">
		{#each SORTS as s (s)}
			<button type="button" onclick={() => sortBy(s)}>
				{SORT_LABELS[s]}
				{#if f.sort === s && display !== 'shelf'}<span style="color:var(--gold)"
						>{f.order === 'asc' ? 'croissant ↑' : 'décroissant ↓'}</span
					>{/if}
			</button>
		{/each}
	</div>
	<div class="label-row">Étagère</div>
	<div class="chips-wrap">
		<button
			type="button"
			class="select-chip"
			class:on={display === 'shelf' && shelfBy === 'author'}
			onclick={() => setShelf('author')}>Par auteur</button
		>
		<button
			type="button"
			class="select-chip"
			class:on={display === 'shelf' && shelfBy === 'saga'}
			onclick={() => setShelf('saga')}>Par saga</button
		>
	</div>
	<div style="height:8px"></div>
</Sheet>

<Sheet open={sheet === 'filter'} label="Filtrer" onclose={() => (sheet = null)}>
	<h3 class="sheet-title">Filtrer</h3>
	{#if inFolder}
		<div class="label-row">Statut</div>
		<div class="chips-wrap">
			{#each STATUSES as st (st)}
				{@const slug = STATUS_META[st].slug}
				<button
					type="button"
					class="select-chip"
					class:on={f.view === slug}
					onclick={() => {
						sheet = null;
						go({ vue: f.view === slug ? null : slug });
					}}>{STATUS_META[st].label}</button
				>
			{/each}
			{#each [{ slug: 'possedes', label: 'Possédés' }, { slug: 'wishlist', label: 'Wishlist' }] as v (v.slug)}
				<button
					type="button"
					class="select-chip"
					class:on={f.view === v.slug}
					onclick={() => {
						sheet = null;
						go({ vue: f.view === v.slug ? null : v.slug });
					}}>{v.label}</button
				>
			{/each}
		</div>
	{:else if folders.length}
		<div class="label-row">Dossier</div>
		<div class="chips-wrap">
			{#each folders as fo (fo.id)}
				<button
					type="button"
					class="select-chip"
					class:on={f.folder === fo.id}
					onclick={() => {
						sheet = null;
						go({ dossier: f.folder === fo.id ? null : fo.id });
					}}>{fo.name}</button
				>
			{/each}
		</div>
	{/if}
	<div class="label-row">Genre</div>
	<div class="chips-wrap">
		{#each facets.genres as g (g)}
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
		{#each facets.langs as l (l)}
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
	<div class="label-row">Note minimale</div>
	<div class="chips-wrap">
		{#each [5, 4, 3, 2, 1] as n (n)}
			<button
				type="button"
				class="select-chip"
				class:on={f.note === n}
				onclick={() => {
					sheet = null;
					go({ note: f.note === n ? null : String(n) });
				}}>{n === 5 ? '5★' : `${n}★ et plus`}</button
			>
		{/each}
	</div>
	{#if facets.years?.length}
		<div class="label-row">Année de lecture</div>
		<div class="chips-wrap">
			{#each facets.years as y (y)}
				<button
					type="button"
					class="select-chip"
					class:on={f.annee === y}
					onclick={() => {
						sheet = null;
						go({ annee: f.annee === y ? null : String(y) });
					}}>{y}</button
				>
			{/each}
		</div>
	{/if}
	{#if activeCount}
		<button
			class="btn btn-secondary"
			type="button"
			onclick={() => {
				sheet = null;
				go({
					genre: null,
					lang: null,
					note: null,
					annee: null,
					dossier: null,
					...(inFolder ? { vue: null } : {})
				});
			}}>Réinitialiser</button
		>
	{/if}
</Sheet>
