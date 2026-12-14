<script lang="ts">
	import { goto, invalidateAll } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { isKept, type Entry, type ManualInitial, type SagaChoice, type Status } from '$lib/books';
	import { toIsbn13 } from '$lib/isbn';
	import { navMemory } from '$lib/nav-memory.svelte';
	import { GENRE_CHOICES } from '$lib/reading';
	import { api } from '$lib/reading.svelte';
	import { showToast } from '$lib/toast.svelte';
	import Cover from './Cover.svelte';
	import EntryFields from './EntryFields.svelte';
	import Icon from './Icon.svelte';
	import PhotoPicker from './PhotoPicker.svelte';

	/** Formulaire d'ajout (ou de modification) d'un livre absent des catalogues. */
	type Props = { initial: ManualInitial; sagas: SagaChoice[]; fromScanner?: boolean };
	let { initial, sagas, fromScanner = false }: Props = $props();

	const editing = $derived(!!initial.id);
	const LANGS = [
		['fr', 'Français'],
		['en', 'Anglais'],
		['es', 'Espagnol'],
		['de', 'Allemand'],
		['it', 'Italien'],
		['other', 'Autre']
	] as const;

	// Brouillon (copié une fois depuis `initial`)
	const init = (() => initial)();
	let title = $state(init.title);
	let subtitle = $state(init.subtitle ?? '');
	let authors = $state(init.authors.join(', '));
	let isbn = $state(init.isbn ?? '');
	let publisher = $state(init.publisher ?? '');
	let year = $state<number | null>(init.year);
	let pageCount = $state<number | null>(init.pageCount);
	let genre = $state(init.genre ?? '');
	let description = $state(init.description ?? '');
	let language = $state(init.language);
	let coverImageId = $state(init.coverImageId);
	let coverUrl = $state(init.coverUrl);
	let sagaSel = $state<string>(init.saga?.id ?? '');
	let sagaName = $state('');
	let position = $state<number | null>(init.saga?.position ?? null);

	let status = $state<Status | null>(null);
	let owned = $state(false);
	let wishlist = $state(false);
	let folders = $state<string[]>([]);

	let uploading = $state(false);
	let busy = $state(false);
	let errors = $state<Record<string, string>>({});

	const entry = $derived<Entry>({ status, owned, wishlist, folders });
	const authorList = $derived(
		authors
			.split(/[,;]/)
			.map((a) => a.trim())
			.filter(Boolean)
	);
	const isbnOk = $derived(!isbn.trim() || !!toIsbn13(isbn));
	const num = (v: number | null) => (typeof v === 'number' && !Number.isNaN(v) ? v : null);

	function check(): boolean {
		const e: Record<string, string> = {};
		if (!title.trim()) e.title = 'Le titre est obligatoire';
		if (!authorList.length) e.authors = 'Indique au moins un auteur';
		if (!isbnOk) e.isbn = 'ISBN invalide (vérifie les chiffres)';
		if (sagaSel && !num(position)) e.saga = 'Indique le numéro du tome';
		if (sagaSel === 'new' && !sagaName.trim()) e.saga = 'Donne un nom à la saga';
		if (!editing && !isKept(entry)) e.entry = 'Choisis un statut, Possédé, Wishlist ou un dossier';
		errors = e;
		return !Object.keys(e).length;
	}

	async function submit(ev: SubmitEvent) {
		ev.preventDefault();
		if (!check()) {
			// Remonter jusqu'à la première erreur
			requestAnimationFrame(() =>
				document.querySelector('.manual .inline-error')?.scrollIntoView({ block: 'center' })
			);
			return;
		}
		busy = true;
		const book = {
			title,
			subtitle,
			authors: authorList,
			isbn,
			publisher,
			year: num(year),
			pageCount: num(pageCount),
			genre,
			description,
			language,
			coverImageId,
			saga: sagaSel
				? {
						id: sagaSel === 'new' ? null : sagaSel,
						name: sagaSel === 'new' ? sagaName.trim() : null,
						position: num(position)
					}
				: null
		};
		try {
			if (editing) {
				await api('PUT', `/livres/${initial.id}/manuel`, book);
				showToast({ title: 'Fiche modifiée', sub: title });
				await invalidateAll();
				await goto(resolve(`/livres/${initial.id}`), { replaceState: true });
			} else {
				const r = await api('POST', '/livres/manuel', { book, entry });
				showToast({ title: 'Livre ajouté à ta bibliothèque', sub: title });
				// Bibliothèque, dossiers, sagas : rechargés au prochain affichage
				await invalidateAll();
				// Venu du scanner : on y retourne pour continuer à scanner (sans doubler l'historique)
				if (fromScanner && navMemory.inApp) history.back();
				else if (fromScanner) await goto(resolve('/scanner'), { replaceState: true });
				else await goto(resolve(`/livres/${r.id}`), { replaceState: true });
			}
		} catch (x) {
			errors = { form: (x as Error).message };
		} finally {
			busy = false;
		}
	}
</script>

<form class="manual" onsubmit={submit} novalidate>
	<div class="manual-cover">
		<Cover book={{ title: title || 'Titre', authors: authorList, coverUrl }} width={120} eager />
		<div>
			<div class="label-row" style="margin-top:0">Couverture <span>· facultatif</span></div>
			<PhotoPicker
				kind="COVER"
				bind:busy={uploading}
				onuploaded={(img) => {
					coverImageId = img.id;
					coverUrl = img.url;
				}}
			/>
			{#if coverImageId}
				<button
					type="button"
					class="btn-text danger"
					onclick={() => {
						coverImageId = null;
						coverUrl = null;
					}}>Retirer la photo</button
				>
			{/if}
		</div>
	</div>

	<label class="form-row">
		<span>Titre <em>*</em></span>
		<input class="form-input" bind:value={title} maxlength={300} autocomplete="off" />
	</label>
	{#if errors.title}<p class="inline-error">{errors.title}</p>{/if}

	<label class="form-row">
		<span>Auteur(s) <em>*</em> <small>· sépare-les par une virgule</small></span>
		<input
			class="form-input"
			bind:value={authors}
			maxlength={600}
			autocomplete="off"
			placeholder="J.K. Rowling, Jim Kay"
		/>
	</label>
	{#if errors.authors}<p class="inline-error">{errors.authors}</p>{/if}

	<label class="form-row">
		<span>Sous-titre</span>
		<input class="form-input" bind:value={subtitle} maxlength={300} autocomplete="off" />
	</label>

	<div class="form-grid">
		<label class="form-row">
			<span>ISBN</span>
			<input
				class="form-input"
				bind:value={isbn}
				inputmode="numeric"
				maxlength={20}
				autocomplete="off"
				placeholder="978…"
			/>
		</label>
		<label class="form-row">
			<span>Langue</span>
			<select class="form-input" bind:value={language}>
				{#each LANGS as [v, l] (v)}<option value={v}>{l}</option>{/each}
			</select>
		</label>
	</div>
	{#if errors.isbn}<p class="inline-error">{errors.isbn}</p>{/if}

	<label class="form-row">
		<span>Éditeur</span>
		<input class="form-input" bind:value={publisher} maxlength={120} autocomplete="off" />
	</label>

	<div class="form-grid">
		<label class="form-row">
			<span>Année</span>
			<input
				class="form-input"
				type="number"
				inputmode="numeric"
				bind:value={year}
				min="1000"
				max="2100"
			/>
		</label>
		<label class="form-row">
			<span>Pages</span>
			<input
				class="form-input"
				type="number"
				inputmode="numeric"
				bind:value={pageCount}
				min="1"
				max="20000"
			/>
		</label>
	</div>

	<label class="form-row">
		<span>Genre</span>
		<input class="form-input" bind:value={genre} list="genres" maxlength={60} autocomplete="off" />
		<datalist id="genres">
			{#each GENRE_CHOICES as g (g)}<option value={g}></option>{/each}
		</datalist>
	</label>

	<div class="form-grid saga-grid">
		<label class="form-row">
			<span>Saga</span>
			<select class="form-input" bind:value={sagaSel}>
				<option value="">Aucune</option>
				{#each sagas as s (s.id)}<option value={s.id}>{s.name}</option>{/each}
				<option value="new">Nouvelle saga…</option>
			</select>
		</label>
		{#if sagaSel}
			<label class="form-row">
				<span>Tome n°</span>
				<input
					class="form-input"
					type="number"
					inputmode="numeric"
					bind:value={position}
					min="1"
					max="200"
				/>
			</label>
		{/if}
	</div>
	{#if sagaSel === 'new'}
		<label class="form-row">
			<span>Nom de la saga</span>
			<input class="form-input" bind:value={sagaName} maxlength={120} autocomplete="off" />
		</label>
	{/if}
	{#if errors.saga}<p class="inline-error">{errors.saga}</p>{/if}

	<label class="form-row">
		<span>Résumé</span>
		<textarea class="text-area" bind:value={description} rows={5} maxlength={5000}></textarea>
	</label>

	{#if !editing}
		<EntryFields bind:status bind:owned bind:wishlist bind:folders />
		{#if errors.entry}<p class="inline-error">{errors.entry}</p>{/if}
	{/if}

	{#if errors.form}<p class="inline-error" role="alert">{errors.form}</p>{/if}
	<div style="height:18px"></div>
	<button class="btn btn-primary" type="submit" disabled={busy || uploading}>
		{#if editing}Enregistrer{:else}<Icon name="plus" />Ajouter à ma bibliothèque{/if}
	</button>
	<p class="sheet-note" style="justify-content:center">
		<Icon name="lock" />Cette fiche n’est modifiable que par toi.
	</p>
</form>
