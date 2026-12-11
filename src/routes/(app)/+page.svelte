<script lang="ts">
	import { resolve } from '$app/paths';
	import { formatBooks } from '$lib/domain';
	import { VIEWS, type BookSummary, type Entry } from '$lib/books';
	import { saveWithUndo } from '$lib/library.svelte';
	import BookList from '$lib/components/BookList.svelte';
	import BookTile from '$lib/components/BookTile.svelte';
	import Cover from '$lib/components/Cover.svelte';
	import FolderSheet from '$lib/components/FolderSheet.svelte';
	import FolderTile from '$lib/components/FolderTile.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import OfflineBanner from '$lib/components/OfflineBanner.svelte';
	import SagaCard from '$lib/components/SagaCard.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	let newFolder = $state(false);

	const view = $derived(data.mode === 'list' ? data.filters.view : null);
	const viewLabel = $derived(VIEWS.find((v) => v.slug === view)?.label ?? 'Tout');

	function tabHref(slug: string) {
		return slug === 'tous' ? resolve('/') : resolve('/') + `?vue=${slug}`;
	}

	function finish(b: BookSummary & Entry) {
		saveWithUndo(b, b, { ...b, status: 'LU' }, () => {});
	}

	const daysSince = (d: Date | null) =>
		d ? Math.max(0, Math.round((Date.now() - new Date(d).getTime()) / 86_400_000)) : null;
</script>

<svelte:head><title>{view ? `${viewLabel} · ` : ''}Bibliothèque · myBooks</title></svelte:head>

<main class="content">
	<OfflineBanner />
	<header class="lib-head">
		<div>
			<h1>Bibliothèque</h1>
			<span class="count"
				>{formatBooks(data.counts.tous)}{#if data.challenge?.goal}
					· <a class="count-link" href={resolve('/profil')}
						>défi {data.challenge.year} : {data.challenge.read}/{data.challenge.goal}</a
					>{/if}</span
			>
		</div>
		<div class="head-actions">
			{#if data.mode === 'home'}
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
		{#if data.counts.tous === 0 && !data.folders.length}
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

			<div class="section-head">
				<h2>Mes dossiers</h2>
				{#if data.folders.length}<a href={resolve('/dossiers')}>Voir tout</a>{/if}
			</div>
			<div class="rail folder-rail">
				{#each data.folders as f (f.id)}
					<FolderTile folder={f} />
				{/each}
				<button type="button" class="folder-tile new" onclick={() => (newFolder = true)}>
					<span class="folder-ico"><Icon name="plus" /></span>
					<b>Nouveau</b>
					<small>dossier</small>
				</button>
			</div>

			{#await data.sagas}
				<div class="section-head"><h2>Mes sagas</h2></div>
				<div class="saga-card skeleton"></div>
			{:then sagas}
				{#if sagas.length}
					<div class="section-head">
						<h2>Mes sagas</h2>
						<a href={resolve('/sagas')}>Voir tout</a>
					</div>
					<div class="saga-list">
						{#each sagas.slice(0, 3) as s (s.id)}
							<SagaCard saga={s} />
						{/each}
					</div>
				{/if}
			{/await}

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

			{#if data.sections.recent.length}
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
			{/if}
		{/if}
	{:else}
		<BookList
			items={data.items}
			filters={data.filters}
			facets={data.facets}
			placeholder="Chercher dans {viewLabel === 'Tout' ? 'ma bibliothèque' : viewLabel}"
		/>
	{/if}
</main>

<FolderSheet open={newFolder} onclose={() => (newFolder = false)} />
