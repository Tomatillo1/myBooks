<script lang="ts">
	import Icon from './Icon.svelte';

	/**
	 * Note en étoiles (valeur 1 à 10 = demi-étoiles).
	 * Avec `onchange` : saisie au doigt (toucher la moitié gauche d'une étoile = demi-étoile,
	 * glisser pour ajuster ; toucher à nouveau la même note l'efface).
	 */
	type Props = { value: number | null; size?: number; onchange?: (v: number | null) => void };
	let { value, size = 16, onchange }: Props = $props();

	let box: HTMLDivElement | undefined = $state();
	let dragging = false;
	let start: number | null = null;

	function at(x: number): number {
		const r = box!.getBoundingClientRect();
		const v = Math.ceil(((x - r.left) / r.width) * 10);
		return Math.min(10, Math.max(1, v));
	}
	function down(e: PointerEvent) {
		if (!onchange) return;
		dragging = true;
		start = value;
		box!.setPointerCapture(e.pointerId);
		onchange(at(e.clientX));
	}
	function move(e: PointerEvent) {
		if (dragging) onchange!(at(e.clientX));
	}
	function up(e: PointerEvent) {
		if (!dragging) return;
		dragging = false;
		const v = at(e.clientX);
		// Un simple toucher sur la note déjà choisie l'efface
		if (start === v) onchange!(null);
	}
	function key(e: KeyboardEvent) {
		if (!onchange) return;
		if (e.key === 'ArrowRight' || e.key === 'ArrowUp') onchange(Math.min(10, (value ?? 0) + 1));
		else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown')
			onchange((value ?? 0) > 1 ? (value ?? 0) - 1 : null);
		else return;
		e.preventDefault();
	}
</script>

{#if onchange}
	<div
		bind:this={box}
		class="stars input"
		style:--s="{size}px"
		role="slider"
		tabindex="0"
		aria-label="Ma note"
		aria-valuemin={0}
		aria-valuemax={5}
		aria-valuenow={(value ?? 0) / 2}
		aria-valuetext={value ? `${(value / 2).toLocaleString('fr-FR')} sur 5` : 'Pas de note'}
		onpointerdown={down}
		onpointermove={move}
		onpointerup={up}
		onpointercancel={() => (dragging = false)}
		onkeydown={key}
	>
		{#each [1, 2, 3, 4, 5] as i (i)}
			{@const v = value ?? 0}
			<Icon
				name={v >= i * 2 ? 'star' : v === i * 2 - 1 ? 'star-half' : 'star'}
				fill={v >= i * 2 - 1}
				class={v >= i * 2 - 1 ? 'on' : ''}
			/>
		{/each}
	</div>
{:else if value}
	<span class="stars" style:--s="{size}px" aria-label="{(value / 2).toLocaleString('fr-FR')} sur 5">
		{#each [1, 2, 3, 4, 5] as i (i)}
			<Icon
				name={value >= i * 2 ? 'star' : value === i * 2 - 1 ? 'star-half' : 'star'}
				fill={value >= i * 2 - 1}
				class={value >= i * 2 - 1 ? 'on' : ''}
			/>
		{/each}
	</span>
{/if}
