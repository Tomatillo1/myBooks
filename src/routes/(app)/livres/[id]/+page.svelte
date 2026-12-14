<script lang="ts">
	import { resolve } from '$app/paths';
	import { navMemory } from '$lib/nav-memory.svelte';
	import {
		EMPTY_ENTRY,
		STATUS_META,
		authorsLabel,
		sagaSlug,
		shopLinks,
		type BookSagaInfo,
		type BookSummary,
		type Entry
	} from '$lib/books';
	import { saveWithUndo } from '$lib/library.svelte';
	import AddSheet from '$lib/components/AddSheet.svelte';
	import BookTile from '$lib/components/BookTile.svelte';
	import Cover from '$lib/components/Cover.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import FolderPills from '$lib/components/FolderPills.svelte';
	import PlusButton from '$lib/components/PlusButton.svelte';
	import BookSagaSheet from '$lib/components/BookSagaSheet.svelte';
	import SagaSheet from '$lib/components/SagaSheet.svelte';
	import Sheet from '$lib/components/Sheet.svelte';
	import QuoteSheet from '$lib/components/QuoteSheet.svelte';
	import ReadingSheet from '$lib/components/ReadingSheet.svelte';
	import ReviewSheet from '$lib/components/ReviewSheet.svelte';
	import Stars from '$lib/components/Stars.svelte';
	import Avatar from '$lib/components/Avatar.svelte';
	import RecommendSheet from '$lib/components/RecommendSheet.svelte';
	import StatusPill from '$lib/components/StatusPill.svelte';
	import { avatarUrl } from '$lib/friends';
	import {
		formatRating,
		formatSpan,
		ordinal,
		type QuoteItem,
		type ReadingItem
	} from '$lib/reading';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	// « Chez mes amis » : replié au-delà de 4 amis (lisible même avec beaucoup d'amis)
	const FRIENDS_SHOWN = 4;
	let friendsAll = $state(false);
	let recoOpen = $state(false);

	let entry = $state<Entry | null>(null);
	let adding = $state<BookSummary | null>(null);
	let addingEntry = $state<Entry | null>(null);
	let menu = $state(false);
	let confirmRemove = $state(false);
	let expanded = $state(false);
	let saga = $state<BookSagaInfo | null>(null);
	let sagaOpen = $state<string | null>(null);
	let sagaEdit = $state(false);
	let foldersOpen = $state(false);
	let folderDraft = $state<string[]>([]);
	// Ma lecture : feuille ouverte (null = fermée ; 'new' = nouvelle lecture / citation)
	let readingEdit = $state<ReadingItem | 'new' | null>(null);
	let quoteEdit = $state<QuoteItem | 'new' | null>(null);
	let reviewOpen = $state(false);
	let reviewExpanded = $state(false);

	const rd = $derived(data.reading);
	const review = $derived(rd.review);

	$effect(() => {
		entry = data.entry;
		expanded = false;
		saga = null;
		const p = data.saga;
		p.then((s) => {
			if (data.saga === p) saga = s;
		});
	});

	/** Après « Ajouter la saga » : recompte des tomes manquants et de ma place pour ce livre. */
	function refreshSaga() {
		const p = data.saga;
		p.then((s) => {
			if (data.saga === p) saga = s;
		});
	}

	function saveFolders() {
		foldersOpen = false;
		const cur = entry ?? EMPTY_ENTRY;
		saveWithUndo(b, entry, { ...cur, folders: folderDraft }, (e) => (entry = e));
	}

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
		const cur = entry ?? EMPTY_ENTRY;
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

	/** Couverture en plein écran : l'image déjà affichée d'abord, puis une version plus nette. */
	let zoom = $state(false);
	let zoomSrc = $state<string | null>(null);
	$effect(() => {
		if (!zoom || !b.coverUrl) return;
		zoomSrc = b.coverUrl;
		const esc = (e: KeyboardEvent) => e.key === 'Escape' && (zoom = false);
		addEventListener('keydown', esc);
		const big = bigCover(b.coverUrl);
		if (big !== b.coverUrl && navigator.onLine) {
			const img = new Image();
			img.referrerPolicy = 'no-referrer';
			img.onload = () => {
				// Google renvoie parfois une image « pas de couverture » minuscule : on garde l'actuelle
				if (zoom && img.naturalWidth > 200 && img.naturalHeight > img.naturalWidth) zoomSrc = big;
			};
			img.src = big;
		}
		return () => removeEventListener('keydown', esc);
	});
	function bigCover(u: string): string {
		if (/books\.google|googleusercontent/.test(u))
			return u.replace(/([?&])fife=w\d+/, '$1fife=w900');
		if (u.includes('covers.openlibrary.org')) return u.replace(/-[SM]\.jpg/, '-L.jpg');
		return u;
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
		{#if b.coverUrl}
			<button
				class="cover-zoom-btn"
				type="button"
				aria-label="Voir la couverture en grand"
				onclick={() => (zoom = true)}><Cover book={b} width={150} eager /></button
			>
		{:else}
			<Cover book={b} width={150} eager />
		{/if}
		<h1>{b.title}</h1>
		{#if b.subtitle}<p class="subtitle">{b.subtitle}</p>{/if}
		<p class="author">{authorsLabel(b.authors)}</p>
		{#if review?.rating}
			<button class="head-stars" type="button" onclick={() => (reviewOpen = true)}
				><Stars value={review.rating} size={18} /><span>{formatRating(review.rating)}</span></button
			>
		{/if}
		{#if saga}
			<span class="saga-line">
				<a class="saga-badge" href={resolve(`/sagas/${sagaSlug(saga.id)}`)}
					><Icon name="stack" />{saga.name}{saga.position
						? ` · tome ${saga.position} sur ${saga.total}`
						: ` · ${saga.total} tomes`}</a
				>
				{#if entry && data.user.sagaEdit}
					<button
						class="saga-edit-btn"
						type="button"
						aria-label="Changer la saga"
						onclick={() => (sagaEdit = true)}><Icon name="edit" /></button
					>
				{/if}
			</span>
		{:else if entry && data.user.sagaEdit}
			<button class="saga-badge ghost" type="button" onclick={() => (sagaEdit = true)}
				><Icon name="plus" />Ranger dans une saga</button
			>
		{/if}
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
		<button
			type="button"
			class="toggle-tile"
			class:on={!!entry?.folders.length}
			onclick={() => {
				folderDraft = [...(entry?.folders ?? [])];
				foldersOpen = true;
			}}
			><Icon name="folder" fill={!!entry?.folders.length} />{entry?.folders.length
				? `${entry.folders.length} dossier${entry.folders.length > 1 ? 's' : ''}`
				: 'Dossiers'}</button
		>
	</div>
	{#if saga && saga.missing > 0}
		<button class="btn btn-secondary saga-btn" type="button" onclick={() => (sagaOpen = saga!.id)}
			><Icon name="stack" />Ajouter la saga · {saga.missing} tome{saga.missing > 1 ? 's' : ''} manquant{saga.missing >
			1
				? 's'
				: ''}</button
		>
	{/if}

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

	<!-- Ma lecture -->
	<div class="section-head">
		<h2>Ma lecture</h2>
		<button class="head-link" type="button" onclick={() => (readingEdit = 'new')}
			><Icon name="plus" />Nouvelle lecture</button
		>
	</div>
	{#if rd.readings.length}
		<div class="card-list">
			{#each rd.readings as r, i (r.id)}
				<button class="reading-line" type="button" onclick={() => (readingEdit = r)}>
					<Icon name={r.finishedAt ? 'check-circle' : 'book-open'} fill={!!r.finishedAt} />
					<span>
						<b>{ordinal(rd.readings.length - i)} lecture</b>
						<small>{formatSpan(r)}</small>
					</span>
					<Icon name="edit" class="muted-ico" />
				</button>
			{/each}
		</div>
	{/if}
	{#if entry?.status === 'LU' && !rd.readings.some((r) => r.finishedAt)}
		<!-- Lu sans date (import, ou « Je ne sais plus ») -->
		<div class="card-list" style:margin-top={rd.readings.length ? '8px' : null}>
			<button class="reading-line" type="button" onclick={() => (readingEdit = 'new')}>
				<Icon name="check-circle" fill />
				<span>
					<b>Lu</b>
					<small>Date inconnue · touche pour l’ajouter</small>
				</span>
				<Icon name="plus" class="muted-ico" />
			</button>
		</div>
	{:else if !rd.readings.length}
		<p class="empty-line">Pas encore de lecture enregistrée.</p>
	{/if}

	<!-- Mon avis -->
	<div class="section-head">
		<h2>Mon avis</h2>
		{#if review}<button class="head-link" type="button" onclick={() => (reviewOpen = true)}
				>Modifier</button
			>{/if}
	</div>
	{#if review}
		<button class="review-card" type="button" onclick={() => (reviewOpen = true)}>
			{#if review.rating}
				<span class="review-stars"
					><Stars value={review.rating} size={18} /><b>{formatRating(review.rating)}/5</b></span
				>
			{/if}
			{#if review.text}<p class:clamped={!reviewExpanded}>{review.text}</p>{/if}
			<small
				><Icon name={review.visibility === 'PRIVATE' ? 'lock' : 'users'} />{review.visibility ===
				'PRIVATE'
					? 'Privé'
					: 'Visible par mes amis'}</small
			>
		</button>
		{#if review.text && review.text.length > 240}
			<button class="more-link" type="button" onclick={() => (reviewExpanded = !reviewExpanded)}
				>{reviewExpanded ? 'Réduire' : 'Lire la suite'}</button
			>
		{/if}
	{:else}
		<button class="write-card" type="button" onclick={() => (reviewOpen = true)}>
			<span class="stars" style:--s="22px"
				>{#each [1, 2, 3, 4, 5] as i (i)}<Icon name="star" />{/each}</span
			>
			<span>Écrire un avis</span>
		</button>
	{/if}

	<!-- Mes citations -->
	<div class="section-head">
		<h2>Mes citations</h2>
		<button class="head-link" type="button" onclick={() => (quoteEdit = 'new')}
			><Icon name="plus" />Ajouter</button
		>
	</div>
	{#each rd.quotes as q (q.id)}
		<button class="quote-card" type="button" onclick={() => (quoteEdit = q)}>
			{#if q.text}<p>« {q.text} »</p>{/if}
			{#if q.imageUrl}<img
					class="quote-thumb"
					src={q.imageUrl}
					alt="Page photographiée"
					loading="lazy"
				/>{/if}
			{#if q.page}<small>page {q.page}</small>{/if}
		</button>
	{:else}
		<p class="empty-line">Garde ici les phrases qui t’ont marqué, avec la page.</p>
	{/each}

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

	{#await data.friends then friends}
		{#if friends.length}
			<div class="section-head">
				<h2>Chez mes amis <small class="count" style="display:inline">{friends.length}</small></h2>
				<button type="button" onclick={() => (recoOpen = true)}>Recommander</button>
			</div>
			{#each friendsAll ? friends : friends.slice(0, FRIENDS_SHOWN) as fr (fr.username)}
				<a class="friend-book" href={resolve(`/u/${fr.username}`)}>
					<span class="person-avatar"
						><Avatar username={fr.username} version={fr.avatarVersion} url={avatarUrl(fr)} /></span
					>
					<span class="friend-book-txt">
						<span class="friend-book-head">
							<b>{fr.username}</b>
							{#if fr.status}<StatusPill status={fr.status} small />{:else if fr.wishlist}<small
									class="friend-wish"><Icon name="heart" fill />Wishlist</small
								>{:else if fr.owned}<small class="friend-wish">Possédé</small>{/if}
						</span>
						{#if fr.rating}<span class="review-stars"
								><Stars value={fr.rating} size={13} /><small>{formatRating(fr.rating)}/5</small
								></span
							>{/if}
						{#if fr.review}<p>{fr.review}</p>{/if}
					</span>
				</a>
			{/each}
			{#if friends.length > FRIENDS_SHOWN}
				<button class="more-link" type="button" onclick={() => (friendsAll = !friendsAll)}
					>{friendsAll ? 'Réduire' : `Voir les ${friends.length}`}</button
				>
			{/if}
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
	saga={adding?.id === b.id ? saga : null}
	onsaga={() => {
		adding = null;
		sagaOpen = saga?.id ?? null;
	}}
	entry={adding && adding.id === b.id ? entry : addingEntry}
	onclose={() => (adding = null)}
	onsaved={(id, e) => {
		if (id === b.id) entry = e;
	}}
/>

<Sheet open={menu} label="Actions" onclose={() => (menu = false)}>
	<div class="option-list">
		{#if data.editable}
			<a href={resolve(`/livres/${b.id}/modifier`)} data-net onclick={() => (menu = false)}
				><span>Modifier la fiche</span><Icon name="edit" /></a
			>
		{/if}
		<button type="button" onclick={share}
			><span>Partager le lien</span><Icon name="paper-plane" /></button
		>
		<button
			type="button"
			data-net
			onclick={() => {
				menu = false;
				recoOpen = true;
			}}><span>Recommander à un ami</span><Icon name="users" /></button
		>
		{#if entry}
			<button
				type="button"
				style="color:var(--danger)"
				data-net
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
				await saveWithUndo(b, entry, EMPTY_ENTRY, (e) => (entry = e));
			}}>Retirer</button
		>
	</div>
</Sheet>

<RecommendSheet open={recoOpen} bookId={b.id} title={b.title} onclose={() => (recoOpen = false)} />

<SagaSheet sagaId={sagaOpen} onclose={() => (sagaOpen = null)} onadded={refreshSaga} />
<BookSagaSheet
	open={sagaEdit}
	bookId={b.id}
	current={saga}
	onclose={() => (sagaEdit = false)}
	onsaved={(s) => (saga = s)}
/>

<Sheet open={foldersOpen} label="Dossiers" onclose={() => (foldersOpen = false)}>
	<h3 class="sheet-title">Dossiers</h3>
	<FolderPills bind:selected={folderDraft} />
	<div style="height:16px"></div>
	<button class="btn btn-primary" type="button" onclick={saveFolders}>Enregistrer</button>
</Sheet>

<ReadingSheet
	open={readingEdit !== null}
	bookId={b.id}
	reading={readingEdit === 'new' ? null : readingEdit}
	onclose={() => (readingEdit = null)}
/>
<ReviewSheet open={reviewOpen} bookId={b.id} {review} onclose={() => (reviewOpen = false)} />
<QuoteSheet
	open={quoteEdit !== null}
	bookId={b.id}
	quote={quoteEdit === 'new' ? null : quoteEdit}
	onclose={() => (quoteEdit = null)}
/>

{#if zoom && zoomSrc}
	<div
		class="cover-zoom"
		role="dialog"
		aria-modal="true"
		aria-label="Couverture"
		tabindex="-1"
		onclick={() => (zoom = false)}
		onkeydown={() => {}}
	>
		<img src={zoomSrc} alt="Couverture de {b.title}" referrerpolicy="no-referrer" />
		<button class="glass-btn" type="button" aria-label="Fermer" onclick={() => (zoom = false)}
			><Icon name="x" /></button
		>
	</div>
{/if}
