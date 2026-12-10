<script lang="ts">
	import { STATUSES, STATUS_META, type Status } from '$lib/books';
	import FolderPills from './FolderPills.svelte';
	import Icon from './Icon.svelte';

	/** Réglages d'un livre : statut (facultatif), Possédé, Wishlist, dossiers. */
	type Props = { status: Status | null; owned: boolean; wishlist: boolean; folders: string[] };
	let {
		status = $bindable(),
		owned = $bindable(),
		wishlist = $bindable(),
		folders = $bindable()
	}: Props = $props();
</script>

<div class="label-row">Statut <span>· facultatif, touche à nouveau pour l’enlever</span></div>
<div class="status-grid">
	{#each STATUSES as s (s)}
		{@const m = STATUS_META[s]}
		<button
			type="button"
			class="status-tile"
			class:on={status === s}
			style:--st={m.color}
			aria-pressed={status === s}
			onclick={() => (status = status === s ? null : s)}
		>
			<Icon name={m.icon} />
			<span>{m.label}</span>
		</button>
	{/each}
</div>
<div class="toggle-row">
	<button
		type="button"
		class="toggle-tile"
		class:on={owned}
		aria-pressed={owned}
		onclick={() => (owned = !owned)}><Icon name="books" fill={owned} />Possédé</button
	>
	<button
		type="button"
		class="toggle-tile"
		class:on={wishlist}
		aria-pressed={wishlist}
		onclick={() => (wishlist = !wishlist)}><Icon name="heart" fill={wishlist} />Wishlist</button
	>
</div>
<div class="label-row">Dossiers</div>
<FolderPills bind:selected={folders} />
