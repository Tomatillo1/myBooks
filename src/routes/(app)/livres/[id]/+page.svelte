<script lang="ts">
	import { resolve } from '$app/paths';
	import { navMemory } from '$lib/nav-memory.svelte';
	import { STATUS_META, authorsLabel, shopLinks, type BookSummary, type Entry } from '$lib/books';
	import { saveWithUndo } from '$lib/library.svelte';
	import AddSheet from '$lib/components/AddSheet.svelte';
	import BookTile from '$lib/components/BookTile.svelte';
	import Cover from '$lib/components/Cover.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import PlusButton from '$lib/components/PlusButton.svelte';
	import Sheet from '$lib/components/Sheet.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	let entry = $state<Entry | null>(null);
	let adding = $state<BookSummary | null>(null);
	let addingEntry = $state<Entry | null>(null);
	let menu = $state(false);
	let confirmRemove = $state(false);
	let expanded = $state(false);

	$effect(() => {
		entry = data.entry;
		expanded = false;
	});

	const b = $derived(data.book);
	const LANGS: Record<string, string> = {
		fr: 'Français',
		en: 'Anglais',
		es: 'Espagnol',
		de: 'Allemand',
		it: 'Italien'
	};
	const infos = $derived(
		[
			['Pages', b.pageCount ? String(b.pageCount) : null],
			['Éditeur', b.publisher],
			['Parution', b.publishedDate],
			['Genre', b.categories.slice(0, 2).join(' · ') || null],
			['Langue', b.language ? (LANGS[b.language] ?? b.language) : null],
			['ISBN', b.isbn13 ?? b.isbn10]
		].filter((r): r is [string, string] => !!r[1])
	);

	function toggle(key: 'owned' | 'wishlist') {
		const cur = entry ?? { status: null, owned: false, wishlist: false };
		saveWithUndo(b, entry, { ...cur, [key]: !cur[key] }, (e) => (entry = e));
	}

	function back(e: MouseEvent) {
		if (navMemory.inApp && history.length > 1) {
			e.preventDefault();
			history.back();
		}
	}

	async function share() {
		menu = false;
		const url = location.href;
		if (navigator.share) await navigator.share({ title: b.title, url }).catch(() => {});
		else await navigator.clipboard?.writeText(url);
	}
</script>

<svelte:head><title>{b.title} · myBooks</title></svelte:head>

<main class="content fiche">
	{#if b.coverUrl}
		<div class="fiche-bg"><img src={b.coverUrl} alt="" referrerpolicy="no-referrer" /></div>
	{/if}
	<div class="fiche-top">
		<a class="glass-btn" href={resolve('/')} aria-label="Retour" onclick={back}
			><Icon name="back" /></a
		>
		<button
			class="glass-btn"
			type="button"
			aria-label="Plus d’actions"
			onclick={() => (menu = true)}><Icon name="dots" /></button
		>
	</div>

	<div class="fiche-head">
		<Cover book={b} width={150} eager />
		<h1>{b.title}</h1>
		{#if b.subtitle}<p class="subtitle">{b.subtitle}</p>{/if}
		<p class="author">{authorsLabel(b.authors)}</p>
	</div>

	<div class="fiche-actions">
		{#if entry?.status}
			{@const m = STATUS_META[entry.status]}
			<button
				type="button"
				class="toggle-tile status-on"
				style:--st={m.color}
				onclick={() => (adding = b)}><Icon name={m.icon} />{m.label}</button
			>
		{:else}
			<button type="button" class="toggle-tile" onclick={() => (adding = b)}
				><Icon name="plus" />{entry ? 'Statut' : 'Ajouter'}</button
			>
		{/if}
		<button
			type="button"
			class="toggle-tile"
			class:on={entry?.owned}
			aria-pressed={!!entry?.owned}
			onclick={() => toggle('owned')}><Icon name="books" fill={entry?.owned} />Possédé</button
		>
		<button
			type="button"
			class="toggle-tile"
			class:on={entry?.wishlist}
			aria-pressed={!!entry?.wishlist}
			onclick={() => toggle('wishlist')}
			><Icon name="heart" fill={entry?.wishlist} />Wishlist</button
		>
		<button type="button" class="toggle-tile" disabled title="Étape 2"
			><Icon name="folder" />Dossiers</button
		>
	</div>

	{#if b.description}
		<div class="section-head"><h2>Résumé</h2></div>
		<p class="fiche-text" class:clamped={!expanded}>{b.description}</p>
		{#if b.description.length > 280}
			<button class="more-link" type="button" onclick={() => (expanded = !expanded)}
				>{expanded ? 'Réduire' : 'Lire la suite'}</button
			>
		{/if}
	{/if}

	{#if infos.length}
		<div class="section-head"><h2>Informations</h2></div>
		<div style="margin-top:6px">
			{#each infos as [k, v] (k)}
				<div class="info-row"><span>{k}</span><span>{v}</span></div>
			{/each}
		</div>
	{/if}

	<div class="soon" style="margin-top:26px">
		<Icon name="quotes" />
		<div>
			<b>Ma lecture · Mon avis · Mes citations</b>
			<p>Dates de lecture, relectures, note, avis et citations arrivent à l’étape 3.</p>
			<span class="step">Étape 3</span>
		</div>
	</div>

	{#await data.editions}
		<div class="section-head"><h2>Éditions</h2></div>
		<div class="skeleton-rail"><span></span><span></span><span></span></div>
	{:then eds}
		{#if eds.length}
			<div class="section-head">
				<h2>Éditions</h2>
				<span class="count">{eds.length}</span>
			</div>
			<div class="rail">
				{#each eds as e (e.id)}
					<div style="flex:none;width:80px">
						<BookTile book={e} width={80} />
						<small style="font-size:11.5px;color:var(--text-muted)"
							>{e.year ?? ''}{e.year && e.isbn13 ? ' · ' : ''}{e.isbn13 ? 'ISBN' : ''}</small
						>
					</div>
				{/each}
			</div>
		{/if}
	{/await}

	{#await data.sameAuthor}
		<div class="section-head"><h2>Du même auteur</h2></div>
		<div class="skeleton-rail"><span></span><span></span><span></span></div>
	{:then same}
		{#if same.length}
			<div class="section-head"><h2>Du même auteur</h2></div>
			<div class="rail">
				{#each same as s (s.id)}
					<div style="position:relative;flex:none">
						<BookTile book={s} width={80} />
						<span class="rail-plus"
							><PlusButton
								size={28}
								onclick={() => {
									addingEntry = null;
									adding = s;
								}}
							/></span
						>
					</div>
				{/each}
			</div>
		{/if}
	{/await}

	<div class="section-head"><h2>Acheter · avis</h2></div>
	<div class="shops">
		{#each shopLinks(b) as s (s.label)}
			<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- lien externe -->
			<a href={s.href} target="_blank" rel="noopener noreferrer"
				>{s.label}<Icon name="external" /></a
			>
		{/each}
	</div>
	<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- lien externe -->
	<a
		class="btn btn-link"
		href={resolve(`/livres/${b.id}/babelio`)}
		target="_blank"
		rel="noopener noreferrer">Voir les avis sur Babelio<Icon name="external" /></a
	>
</main>

<AddSheet
	book={adding}
	entry={adding && adding.id === b.id ? entry : addingEntry}
	onclose={() => (adding = null)}
	onsaved={(id, e) => {
		if (id === b.id) entry = e;
	}}
/>

<Sheet open={menu} label="Actions" onclose={() => (menu = false)}>
	<div class="option-list">
		<button type="button" onclick={share}
			><span>Partager le lien</span><Icon name="paper-plane" /></button
		>
		<button type="button" disabled title="Étape 6"
			><span style="opacity:.5">Recommander à un ami · étape 6</span><Icon name="users" /></button
		>
		{#if entry}
			<button
				type="button"
				style="color:var(--danger)"
				onclick={() => {
					menu = false;
					confirmRemove = true;
				}}><span>Retirer de ma bibliothèque</span><Icon name="trash" /></button
			>
		{/if}
	</div>
</Sheet>

<Sheet
	open={confirmRemove}
	label="Retirer ce livre ?"
	onclose={() => (confirmRemove = false)}
	confirm
>
	<div class="big-icon danger"><Icon name="trash" /></div>
	<h3>Retirer ce livre ?</h3>
	<p>Il disparaît de ta bibliothèque. Tu pourras annuler juste après.</p>
	<div class="sheet-actions">
		<button class="btn btn-ghost" type="button" onclick={() => (confirmRemove = false)}
			>Annuler</button
		>
		<button
			class="btn btn-danger"
			type="button"
			onclick={async () => {
				confirmRemove = false;
				await saveWithUndo(
					b,
					entry,
					{ status: null, owned: false, wishlist: false },
					(e) => (entry = e)
				);
			}}>Retirer</button
		>
	</div>
</Sheet>
