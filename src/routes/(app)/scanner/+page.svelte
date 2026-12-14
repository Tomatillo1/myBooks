<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { onMount } from 'svelte';
	import {
		EMPTY_ENTRY,
		authorsLabel,
		isKept,
		type BookSummary,
		type Entry,
		type Status
	} from '$lib/books';
	import { formatIsbn, toIsbn13 } from '$lib/isbn';
	import { postEntry } from '$lib/library.svelte';
	import { navMemory } from '$lib/nav-memory.svelte';
	import { api } from '$lib/reading.svelte';
	import { beep, scanFrame, unlockAudio, warmUp } from '$lib/scanner';
	import { showToast } from '$lib/toast.svelte';
	import AddSheet from '$lib/components/AddSheet.svelte';
	import Cover from '$lib/components/Cover.svelte';
	import EntryFields from '$lib/components/EntryFields.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import Sheet from '$lib/components/Sheet.svelte';

	type Hit = { book: BookSummary; entry: Entry | null };
	type Item = { isbn: string; state: 'loading' | 'found' | 'unknown' | 'error'; hit?: Hit };
	type Cam = 'starting' | 'live' | 'denied' | 'nocam' | 'error';

	const MODE_KEY = 'mybooks:scan-mode';
	const SERIES_KEY = 'mybooks:scan-serie';

	let video: HTMLVideoElement | undefined = $state();
	let stream: MediaStream | null = null;
	let cam = $state<Cam>('starting');
	let torchOk = $state(false);
	let torch = $state(false);
	let mode = $state<'one' | 'series'>('one');
	let flash = $state(false); // cadre vert
	let paused = $state(false);

	// Un livre
	let current = $state<Hit | null>(null);
	let unknown = $state<string | null>(null);
	let looking = $state(false);

	// Mode série
	let items = $state<Item[]>([]);
	let last = $state<Item | null>(null);
	let recap = $state(false);
	let status = $state<Status | null>(null);
	let owned = $state(true);
	let wishlist = $state(false);
	let folders = $state<string[]>([]);
	let saving = $state(false);

	// Saisie du code
	let typing = $state(false);
	let typed = $state('');
	let typedErr = $state<string | null>(null);

	const found = $derived(items.filter((i) => i.state === 'found'));
	const missing = $derived(items.filter((i) => i.state === 'unknown' || i.state === 'error'));
	const pending = $derived(items.some((i) => i.state === 'loading'));
	const seriesEntry = $derived<Entry>({ status, owned, wishlist, folders });

	// ---------------------------------------------------------------- caméra
	async function start() {
		cam = 'starting';
		if (!navigator.mediaDevices?.getUserMedia) {
			cam = 'nocam';
			return;
		}
		try {
			stream = await navigator.mediaDevices.getUserMedia({
				audio: false,
				video: {
					facingMode: { ideal: 'environment' },
					width: { ideal: 1920 },
					height: { ideal: 1080 }
				}
			});
			const track = stream.getVideoTracks()[0];
			const caps = (track.getCapabilities?.() ?? {}) as MediaTrackCapabilities & {
				torch?: boolean;
				focusMode?: string[];
			};
			torchOk = !!caps.torch;
			if (caps.focusMode?.includes('continuous'))
				track
					.applyConstraints({ advanced: [{ focusMode: 'continuous' } as MediaTrackConstraintSet] })
					.catch(() => {});
			video!.srcObject = stream;
			await video!.play().catch(() => {});
			cam = 'live';
			loop();
		} catch (e) {
			const name = (e as DOMException).name;
			cam = name === 'NotAllowedError' ? 'denied' : name === 'NotFoundError' ? 'nocam' : 'error';
		}
	}

	function stop() {
		stream?.getTracks().forEach((t) => t.stop());
		stream = null;
		torch = false;
	}

	async function toggleTorch() {
		const track = stream?.getVideoTracks()[0];
		if (!track) return;
		try {
			await track.applyConstraints({ advanced: [{ torch: !torch } as MediaTrackConstraintSet] });
			torch = !torch;
		} catch {
			torchOk = false;
		}
	}

	// ---------------------------------------------------------------- lecture
	const canvas = typeof document !== 'undefined' ? document.createElement('canvas') : null;
	let running = false;
	let lastCode = '';
	let lastSeen = 0;

	function loop() {
		if (running) return;
		running = true;
		const tick = async () => {
			if (!stream) {
				running = false;
				return;
			}
			if (!paused && video && canvas && video.readyState >= 2) {
				try {
					const code = await scanFrame(video, canvas);
					if (code) onCode(code);
				} catch {
					/* image illisible : on continue */
				}
			}
			setTimeout(() => requestAnimationFrame(tick), 120);
		};
		requestAnimationFrame(tick);
	}

	function onCode(isbn: string) {
		const now = Date.now();
		// Le même code ne compte qu'une fois tant qu'il reste devant la caméra
		// (il faut l'écarter ~1,5 s pour le scanner à nouveau)
		const same = isbn === lastCode && now - lastSeen < 1500;
		lastCode = isbn;
		lastSeen = now;
		if (same) return;
		if (mode === 'series' && items.some((i) => i.isbn === isbn)) {
			last = items.find((i) => i.isbn === isbn) ?? null;
			return;
		}
		flash = true;
		setTimeout(() => (flash = false), 600);
		beep();
		if (mode === 'one') lookupOne(isbn);
		else lookupSeries(isbn);
	}

	async function lookup(isbn: string): Promise<Hit | null> {
		const r = await fetch(`/scanner/isbn?code=${isbn}`);
		if (!r.ok) throw new Error((await r.json().catch(() => null))?.message ?? 'Erreur');
		return (await r.json()).hit;
	}

	async function lookupOne(isbn: string) {
		paused = true;
		looking = true;
		try {
			const hit = await lookup(isbn);
			if (hit) current = hit;
			else unknown = isbn;
		} catch (e) {
			showToast({ tone: 'error', title: 'Recherche impossible', sub: (e as Error).message });
			paused = false;
		} finally {
			looking = false;
		}
	}

	async function lookupSeries(isbn: string) {
		const item: Item = { isbn, state: 'loading' };
		items = [...items, item];
		last = item;
		try {
			const hit = await lookup(isbn);
			items = items.map((i) =>
				i.isbn === isbn ? { isbn, state: hit ? 'found' : 'unknown', hit: hit ?? undefined } : i
			);
			// Livre inconnu : on propose tout de suite de l'ajouter à la main (la caméra attend)
			if (!hit) {
				paused = true;
				unknown = isbn;
			}
		} catch {
			items = items.map((i) => (i.isbn === isbn ? { isbn, state: 'error' } : i));
		}
		last = items.find((i) => i.isbn === isbn) ?? null;
	}

	function resume() {
		current = null;
		unknown = null;
		paused = false;
		// Le livre encore devant la caméra ne rouvre pas la feuille aussitôt
		lastSeen = Date.now();
	}

	function submitTyped(e: SubmitEvent) {
		e.preventDefault();
		const isbn = toIsbn13(typed);
		if (!isbn) {
			typedErr = 'ISBN invalide : 10 ou 13 chiffres, vérifie la saisie.';
			return;
		}
		typing = false;
		typed = '';
		typedErr = null;
		lastCode = '';
		paused = false;
		onCode(isbn);
	}

	// ---------------------------------------------------------------- mode série : enregistrement
	function removeItem(isbn: string) {
		items = items.filter((i) => i.isbn !== isbn);
		if (last?.isbn === isbn) last = null;
	}

	async function addAll() {
		const books = found.map((i) => i.hit!.book);
		if (!books.length || !isKept(seriesEntry)) return;
		saving = true;
		try {
			const r = await api('POST', '/bibliotheque/lot', {
				bookIds: books.map((b) => b.id),
				...seriesEntry
			});
			const done = r.done as { bookId: string; before: Entry | null }[];
			const added = done.filter((d) => !d.before).length;
			const updated = done.length - added;
			const parts = [
				added ? `${added} livre${added > 1 ? 's' : ''} ajouté${added > 1 ? 's' : ''}` : '',
				updated ? `${updated} mis à jour` : ''
			].filter(Boolean);
			showToast({
				title: parts.join(' · ') || 'Rien à ajouter',
				sub: r.failed.length ? `${r.failed.length} n’a pas pu être ajouté` : 'dans ta bibliothèque',
				action: {
					label: 'Annuler',
					run: async () => {
						for (const d of done) await postEntry(d.bookId, d.before ?? EMPTY_ENTRY);
						showToast({ title: 'Ajout annulé' });
					}
				}
			});
			// Les livres introuvables restent dans la série pour les ajouter à la main
			items = items.filter((i) => i.state !== 'found');
			last = null;
			if (!items.length) recap = false;
		} catch (e) {
			showToast({ tone: 'error', title: 'Échec de l’enregistrement', sub: (e as Error).message });
		} finally {
			saving = false;
		}
	}

	// ---------------------------------------------------------------- page
	function setMode(m: 'one' | 'series') {
		unlockAudio();
		mode = m;
		localStorage.setItem(MODE_KEY, m);
		resume();
	}

	function close() {
		if (navMemory.inApp && history.length > 1) history.back();
		else goto(resolve('/'));
	}

	/** Ajout à la main (ISBN pré-rempli si connu) ; on revient ensuite au scanner. */
	function addByHand(isbn: string | null) {
		// Le livre quitte la série : il sera ajouté par le formulaire
		if (isbn) removeItem(isbn);
		unknown = null;
		const qs = isbn ? `?isbn=${isbn}&retour=scanner` : '?retour=scanner';
		// La série en cours est gardée : elle revient au retour sur le scanner
		// eslint-disable-next-line svelte/no-navigation-without-resolve -- route résolue + paramètres
		goto(resolve('/livres/nouveau') + qs);
	}

	/** « Ignorer » un ISBN inconnu : il quitte aussi la série. */
	function ignoreUnknown() {
		if (unknown && mode === 'series') removeItem(unknown);
		resume();
	}

	// Série gardée pendant la session (aller ajouter un livre à la main puis revenir)
	let restored = false;
	$effect(() => {
		const keep = items.filter((i) => i.state !== 'loading');
		if (restored) sessionStorage.setItem(SERIES_KEY, JSON.stringify(keep));
	});

	onMount(() => {
		mode = localStorage.getItem(MODE_KEY) === 'series' ? 'series' : 'one';
		try {
			const saved = JSON.parse(sessionStorage.getItem(SERIES_KEY) ?? '[]') as Item[];
			if (Array.isArray(saved)) items = saved;
		} catch {
			/* rien */
		}
		restored = true;
		void warmUp();
		void start();
		const vis = () => {
			if (document.hidden) stop();
			else if (!stream && cam !== 'denied') void start();
		};
		document.addEventListener('visibilitychange', vis);
		return () => {
			document.removeEventListener('visibilitychange', vis);
			stop();
		};
	});
</script>

<svelte:head><title>Scanner · myBooks</title></svelte:head>

<div class="scanner">
	<video bind:this={video} playsinline muted autoplay></video>
	<div class="scan-shade"></div>

	<header class="scan-top">
		<button type="button" class="scan-round" aria-label="Fermer le scanner" onclick={close}
			><Icon name="x" /></button
		>
		<div class="scan-seg" role="radiogroup" aria-label="Mode de scan">
			<button
				type="button"
				role="radio"
				aria-checked={mode === 'one'}
				class:on={mode === 'one'}
				onclick={() => setMode('one')}>Un livre</button
			>
			<button
				type="button"
				role="radio"
				aria-checked={mode === 'series'}
				class:on={mode === 'series'}
				onclick={() => setMode('series')}>Mode série</button
			>
		</div>
		<button
			type="button"
			class="scan-round"
			class:on={torch}
			aria-label={torch ? 'Éteindre la lampe' : 'Allumer la lampe'}
			aria-pressed={torch}
			disabled={!torchOk}
			style:visibility={torchOk ? 'visible' : 'hidden'}
			onclick={toggleTorch}><Icon name="flashlight" fill={torch} /></button
		>
	</header>

	<div class="scan-middle">
		{#if cam === 'live' || cam === 'starting'}
			<p class="scan-hint">
				{looking ? 'Recherche du livre…' : 'Vise le code-barres au dos du livre'}
			</p>
			<div class="scan-frame" class:ok={flash}>
				<span class="scan-line"></span>
			</div>
		{:else}
			<div class="scan-error">
				<div class="big-icon"><Icon name={cam === 'denied' ? 'lock' : 'camera'} /></div>
				{#if cam === 'denied'}
					<h3>Accès à la caméra refusé</h3>
					<p>
						Sur iPhone : Réglages › Safari › Caméra › « Autoriser », puis rouvre le scanner. Tu peux
						aussi taper le code.
					</p>
				{:else if cam === 'nocam'}
					<h3>Pas de caméra disponible</h3>
					<p>Tape le code-barres (ISBN) imprimé sous les barres.</p>
				{:else}
					<h3>La caméra n’a pas démarré</h3>
					<p>Ferme les autres apps qui l’utilisent, puis réessaie.</p>
					<button class="btn btn-secondary" type="button" onclick={start}>Réessayer</button>
				{/if}
			</div>
		{/if}
		<button
			class="scan-type"
			type="button"
			onclick={() => {
				typing = true;
				paused = true;
			}}><Icon name="keyboard" />Taper le code à la main</button
		>
		<button class="scan-type" type="button" onclick={() => addByHand(null)}
			><Icon name="plus" />Pas de code-barres ? Ajout à la main</button
		>

		{#if mode === 'series' && last}
			{#key last.isbn + last.state}
				<div class="scan-last" role="status">
					{#if last.state === 'loading'}
						<span class="spinner"></span>
						<span><b>{formatIsbn(last.isbn)}</b><small>Recherche…</small></span>
					{:else if last.state === 'found' && last.hit}
						<span class="ok-dot"><Icon name="check" /></span>
						<span
							><b>{last.hit.book.title}</b><small
								>{last.hit.entry
									? 'Déjà dans ta bibliothèque'
									: authorsLabel(last.hit.book.authors)}</small
							></span
						>
					{:else}
						<span class="warn-dot"><Icon name="warning" /></span>
						<span
							><b>ISBN {formatIsbn(last.isbn)} inconnu</b><small>À ajouter à la main à la fin</small
							></span
						>
					{/if}
				</div>
			{/key}
		{/if}
	</div>

	{#if mode === 'series'}
		<footer class="scan-tray">
			<div class="tray-covers">
				{#each found.slice(-5) as i, k (i.isbn)}
					<span style:--k={k}><Cover book={i.hit!.book} width={34} /></span>
				{/each}
			</div>
			<div class="tray-count">
				<b>{items.length}</b><span
					>livre{items.length > 1 ? 's' : ''}<br />scanné{items.length > 1 ? 's' : ''}</span
				>
			</div>
			<button
				class="btn btn-primary tray-done"
				type="button"
				disabled={!items.length}
				onclick={() => (recap = true)}>Terminer ({items.length})</button
			>
		</footer>
	{/if}

	<!-- Un livre : feuille d'ajout -->
	<AddSheet
		book={current?.book ?? null}
		entry={current?.entry ?? null}
		refresh={false}
		onclose={resume}
		onsaved={() => {}}
	/>

	<!-- ISBN inconnu (un livre et mode série) -->
	<Sheet open={!!unknown} label="Livre introuvable" onclose={ignoreUnknown} confirm>
		<div class="big-icon"><Icon name="barcode" /></div>
		<h3>ISBN {unknown ? formatIsbn(unknown) : ''} inconnu</h3>
		<p>Ce livre n’est ni dans Google Books ni dans Open Library.</p>
		<div class="sheet-actions">
			<button class="btn btn-ghost" type="button" onclick={ignoreUnknown}>Ignorer</button>
			<button class="btn btn-primary" type="button" onclick={() => addByHand(unknown!)}
				>L’ajouter à la main</button
			>
		</div>
	</Sheet>

	<!-- Saisie du code -->
	<Sheet
		open={typing}
		label="Taper le code"
		onclose={() => {
			typing = false;
			paused = !!current || !!unknown;
		}}
	>
		<h3 class="sheet-title">Taper le code</h3>
		<p class="sheet-note" style="margin-top:4px">
			Les 13 chiffres sous le code-barres (ou l’ISBN à 10 chiffres).
		</p>
		<form onsubmit={submitTyped}>
			<input
				class="form-input isbn-input"
				bind:value={typed}
				inputmode="numeric"
				autocomplete="off"
				maxlength={20}
				placeholder="978 2 07 061275 8"
			/>
			{#if typedErr}<p class="inline-error">{typedErr}</p>{/if}
			<div style="height:14px"></div>
			<button class="btn btn-primary" type="submit" disabled={!typed.trim()}>Chercher</button>
		</form>
	</Sheet>

	<!-- Mode série : récapitulatif -->
	<Sheet open={recap} label="Livres scannés" onclose={() => (recap = false)}>
		<h3 class="sheet-title">
			{found.length} livre{found.length > 1 ? 's' : ''} à ajouter
		</h3>
		{#if pending}<p class="sheet-note"><span class="spinner"></span>Recherche en cours…</p>{/if}
		<div class="recap-list">
			{#each found as i (i.isbn)}
				<div class="recap-row">
					<Cover book={i.hit!.book} width={36} />
					<span>
						<b>{i.hit!.book.title}</b>
						<small
							>{authorsLabel(i.hit!.book.authors)}{#if i.hit!.entry}
								· <em>déjà chez toi</em>{/if}</small
						>
					</span>
					<button
						type="button"
						class="ico-btn"
						aria-label="Retirer {i.hit!.book.title}"
						onclick={() => removeItem(i.isbn)}><Icon name="x" /></button
					>
				</div>
			{/each}
		</div>
		{#if missing.length}
			<div class="label-row">Introuvables <span>· à ajouter à la main</span></div>
			<div class="recap-list">
				{#each missing as i (i.isbn)}
					<div class="recap-row">
						<span class="recap-isbn"><Icon name="barcode" /></span>
						<span><b>ISBN {formatIsbn(i.isbn)}</b><small>Inconnu des catalogues</small></span>
						<button class="btn-text" type="button" onclick={() => addByHand(i.isbn)}>Ajouter</button
						>
						<button
							type="button"
							class="ico-btn"
							aria-label="Ignorer"
							onclick={() => removeItem(i.isbn)}><Icon name="x" /></button
						>
					</div>
				{/each}
			</div>
		{/if}
		{#if found.length}
			<p class="sheet-note">
				<Icon name="books" />Ces réglages s’appliquent à tous. Un livre déjà chez toi garde les
				siens (on ajoute seulement).
			</p>
			<EntryFields bind:status bind:owned bind:wishlist bind:folders />
			<div style="height:16px"></div>
			<button
				class="btn btn-primary"
				type="button"
				disabled={saving || pending || !isKept(seriesEntry)}
				onclick={addAll}
				>{isKept(seriesEntry)
					? `Ajouter ${found.length} livre${found.length > 1 ? 's' : ''}`
					: 'Choisis un statut, Possédé, Wishlist ou un dossier'}</button
			>
		{/if}
		<button
			class="btn btn-link danger"
			type="button"
			onclick={() => {
				items = [];
				last = null;
				recap = false;
			}}>Vider la série</button
		>
	</Sheet>
</div>
