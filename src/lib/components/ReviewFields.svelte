<script lang="ts">
	import type { Visibility } from '$lib/books';
	import { formatRating } from '$lib/reading';
	import Icon from './Icon.svelte';
	import Stars from './Stars.svelte';

	/** Note (demi-étoiles), avis et visibilité — feuilles « J'ai fini » et « Mon avis ». */
	type Props = {
		rating: number | null;
		text: string;
		visibility: Visibility;
		placeholder?: string;
		rows?: number;
	};
	let {
		rating = $bindable(),
		text = $bindable(),
		visibility = $bindable(),
		placeholder = 'Ce que tu en as pensé…',
		rows = 5
	}: Props = $props();
</script>

<div class="label-row">
	Ma note <span>· glisse le doigt pour les demi-étoiles</span>
</div>
<div class="rating-row">
	<Stars value={rating} size={34} onchange={(v) => (rating = v)} />
	<b class="rating-num">{rating ? `${formatRating(rating)}/5` : ''}</b>
</div>

<div class="label-row">Mon avis <span>· facultatif</span></div>
<textarea class="text-area" bind:value={text} {rows} maxlength={5000} {placeholder}></textarea>

<div class="label-row">Visibilité de l’avis</div>
<div class="toggle-row">
	<button
		type="button"
		class="toggle-tile"
		class:on={visibility === 'FRIENDS'}
		aria-pressed={visibility === 'FRIENDS'}
		onclick={() => (visibility = 'FRIENDS')}><Icon name="users" />Mes amis</button
	>
	<button
		type="button"
		class="toggle-tile"
		class:on={visibility === 'PRIVATE'}
		aria-pressed={visibility === 'PRIVATE'}
		onclick={() => (visibility = 'PRIVATE')}><Icon name="lock" />Privé</button
	>
</div>
