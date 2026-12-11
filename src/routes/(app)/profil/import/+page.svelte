<script lang="ts">
	import { beforeNavigate } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { decodeCsv, parseBabelio, ratingOf, statusOf, type BabelioRow } from '$lib/babelio';
	import { api } from '$lib/reading.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import Topbar from '$lib/components/Topbar.svelte';

	type Result = {
		line: number;
		title: string;
		kind: 'found' | 'created' | 'existing' | 'error';
		bookId?: string;
		message?: string;
	};

	// 2 lots de 5 en parallèle : assez rapide sans dépasser la limite de Google Books
	const BATCH = 5;
	const WORKERS = 2;

	let step = $state<'pick' | 'preview' | 'running' | 'done'>('pick');
	let fileError = $state<string | null>(null);
	let rows = $state<BabelioRow[]>([]);
	let results = $state<Result[]>([]);
	let folderId = $state<string | null>(null);
	let fatal = $state<string | null>(null);
	let current = $state('');

	const stats = $derived({
		total: rows.length,
		read: rows.filter((r) => statusOf(r.status).status === 'LU').length,
		toRead: rows.filter((r) => statusOf(r.status).status === 'A_LIRE').length,
		reading: rows.filter((r) => statusOf(r.status).status === 'EN_COURS').length,
		rated: rows.filter((r) => ratingOf(r.note)).length
	});
	const count = (k: Result['kind']) => results.filter((r) => r.kind === k).length;
	/** « 1 trouvé », « 3 trouvés » */
	const pl = (n: number, word: string) => `${n} ${word}${n > 1 ? 's' : ''}`;
	const summary = $derived(
		[
			pl(count('found'), 'trouvé'),
			`${pl(count('created'), 'créé')} à la main`,
			count('existing') ? `${count('existing')} déjà dans ta bibliothèque` : '',
			count('error') ? pl(count('error'), 'erreur') : ''
		]
			.filter(Boolean)
			.join(' · ')
	);
	const created = $derived(results.filter((r) => r.kind === 'created'));
	const errors = $derived(results.filter((r) => r.kind === 'error'));
	const pct = $derived(rows.length ? Math.round((results.length / rows.length) * 100) : 0);

	async function pick(e: Event) {
		const input = e.currentTarget as HTMLInputElement;
		const file = input.files?.[0];
		input.value = '';
		if (!file) return;
		fileError = null;
		if (file.size > 5 * 1024 * 1024) {
			fileError = 'Fichier trop gros (5 Mo maximum).';
			return;
		}
		try {
			rows = parseBabelio(decodeCsv(await file.arrayBuffer()));
			if (!rows.length) throw new Error('Aucun livre dans ce fichier.');
			step = 'preview';
		} catch (x) {
			fileError = (x as Error).message;
		}
	}

	async function send(batch: BabelioRow[]) {
		for (let attempt = 0; ; attempt++) {
			try {
				const r = await api('POST', '/profil/import/lot', { folderId, rows: batch });
				folderId = r.folderId;
				return r.results as Result[];
			} catch (x) {
				// Réseau ou serveur fatigué : on réessaie deux fois avant d'abandonner le lot
				if (attempt >= 2) throw x;
				await new Promise((ok) => setTimeout(ok, 2000 * (attempt + 1)));
			}
		}
	}

	async function start() {
		step = 'running';
		results = [];
		fatal = null;
		const lock = await navigator.wakeLock?.request('screen').catch(() => null);
		try {
			// Premier lot seul : il crée le dossier « Babelio – à trier »
			const queue: BabelioRow[][] = [];
			for (let i = 0; i < rows.length; i += BATCH) queue.push(rows.slice(i, i + BATCH));
			const first = queue.shift()!;
			current = first[0].title;
			const firstResults = await send(first);
			results = [...results, ...firstResults];
			const worker = async () => {
				while (queue.length && !fatal) {
					const batch = queue.shift()!;
					current = batch[0].title;
					try {
						// (lire `results` après l'attente : les autres lots ont pu finir entre-temps)
						const got = await send(batch);
						results = [...results, ...got];
					} catch (x) {
						results = [
							...results,
							...batch.map((r) => ({
								line: r.line,
								title: r.title,
								kind: 'error' as const,
								message: (x as Error).message
							}))
						];
					}
				}
			};
			await Promise.all(Array.from({ length: WORKERS }, worker));
			await api('POST', '/profil/import/fin').catch(() => null);
		} catch (x) {
			fatal = (x as Error).message;
		} finally {
			await lock?.release().catch(() => {});
			results = [...results].sort((a, b) => a.line - b.line);
			step = 'done';
		}
	}

	beforeNavigate(({ cancel, type }) => {
		if (step === 'running' && type !== 'leave') {
			if (!confirm('L’import est en cours. Quitter quand même ? (tu pourras le relancer)'))
				cancel();
		}
	});
</script>

<svelte:window
	onbeforeunload={(e) => {
		if (step === 'running') e.preventDefault();
	}}
/>
<svelte:head><title>Importer depuis Babelio · myBooks</title></svelte:head>

<Topbar title="Importer depuis Babelio" back={resolve('/profil')} />
<main class="content import-page">
	{#if step === 'pick'}
		<div class="import-hero">
			<div class="big-icon"><Icon name="import" /></div>
			<h2>Récupère ta bibliothèque Babelio</h2>
			<p>Tes livres, statuts et notes Babelio arrivent dans myBooks.</p>
		</div>
		<ol class="import-steps">
			<li>
				Sur <b>babelio.com</b> : <b>Profil › Paramétrer le compte › Paramètres</b>, puis
				<b>« Exporter ma bibliothèque »</b>.
			</li>
			<li>
				Babelio télécharge un fichier <b>.csv</b>.
				<b>iPhone</b> : app <b>Fichiers</b> › Sur mon iPhone (ou iCloud Drive) › Téléchargements.
				<b>Android</b> : app <b>Fichiers</b> (ou « Mes fichiers ») › Téléchargements (Download).
			</li>
			<li>Choisis ce fichier ci-dessous.</li>
		</ol>
		<label class="btn btn-primary">
			<Icon name="upload" />Choisir le fichier Babelio
			<input type="file" accept=".csv,text/csv,text/plain" hidden onchange={pick} />
		</label>
		{#if fileError}<p class="inline-error" role="alert">{fileError}</p>{/if}
		<ul class="import-rules">
			<li>Tous les livres sont marqués <b>Possédé</b>.</li>
			<li>Ils sont rangés dans le dossier <b>« Babelio – à trier »</b>.</li>
			<li>
				Les livres <b>lus</b> n’ont pas de date de lecture : ils ne comptent pas dans ton défi.
			</li>
			<li>Un livre déjà dans myBooks garde tes réglages (on ajoute seulement la note).</li>
			<li>Tu peux relancer l’import : pas de doublons.</li>
		</ul>
	{:else if step === 'preview'}
		<div class="import-card">
			<b class="import-big">{stats.total} livres</b>
			<p>
				{stats.read} lus · {stats.toRead} à lire · {stats.reading} en cours · {stats.rated} notés
			</p>
		</div>
		<p class="sheet-note">
			<Icon name="clock" />Compte de 1 à {Math.max(2, Math.round(stats.total / 80))} min. Garde l’appli
			ouverte pendant l’import.
		</p>
		<button class="btn btn-primary" type="button" onclick={start}
			>Importer {stats.total} livres</button
		>
		<button class="btn btn-ghost" type="button" onclick={() => (step = 'pick')}
			>Choisir un autre fichier</button
		>
	{:else if step === 'running'}
		<div class="import-card" role="status" aria-live="polite">
			<b class="import-big">{results.length} / {rows.length}</b>
			<span class="progress big"><span style:width="{pct}%"></span></span>
			<p class="import-current">{current}</p>
			<p>{summary}</p>
		</div>
		<p class="sheet-note"><span class="spinner"></span>Garde l’appli ouverte…</p>
	{:else}
		<div class="import-card">
			<div class="big-icon ok"><Icon name="check" /></div>
			<b class="import-big">Import terminé</b>
			<p>{summary}</p>
		</div>
		{#if fatal}<p class="inline-error" role="alert">{fatal}</p>{/if}
		{#if folderId}
			<a class="btn btn-primary" href={resolve(`/dossiers/${folderId}`)}
				><Icon name="folder" />Voir le dossier « Babelio – à trier »</a
			>
		{/if}
		{#if created.length}
			<div class="section-title">Créés à la main ({created.length})</div>
			<p class="sheet-note" style="margin-top:0">
				Introuvables dans les catalogues : fiches faites avec les infos de Babelio, sans couverture.
				Touche-en une puis ••• › Modifier la fiche pour ajouter une photo.
			</p>
			<div class="rows">
				{#each created as r (r.line)}
					<a class="row-link" href={resolve(`/livres/${r.bookId}`)}
						><Icon name="book" /><span>{r.title}</span><Icon name="chev" class="chev" /></a
					>
				{/each}
			</div>
		{/if}
		{#if errors.length}
			<div class="section-title">Erreurs ({errors.length})</div>
			<p class="sheet-note" style="margin-top:0">
				Relance l’import avec le même fichier pour réessayer : les livres déjà importés ne seront
				pas doublés.
			</p>
			<div class="rows">
				{#each errors as r (r.line)}
					<div class="row-link">
						<Icon name="warning" /><span>{r.title}<small> — {r.message}</small></span>
					</div>
				{/each}
			</div>
		{/if}
		<button class="btn btn-ghost" type="button" onclick={() => (step = 'pick')}
			>Importer un autre fichier</button
		>
	{/if}
</main>
