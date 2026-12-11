<script lang="ts">
	/** Anneau de progression du défi annuel. */
	type Props = { read: number; goal: number; size?: number };
	let { read, goal, size = 64 }: Props = $props();
	const R = 26;
	const C = 2 * Math.PI * R;
	const pct = $derived(Math.min(1, goal ? read / goal : 0));
</script>

<svg class="goal-ring" width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
	<circle cx="32" cy="32" r={R} class="ring-bg" />
	<circle
		cx="32"
		cy="32"
		r={R}
		class="ring-fg"
		stroke-dasharray={C}
		stroke-dashoffset={C * (1 - pct)}
		transform="rotate(-90 32 32)"
	/>
	<text x="32" y="37" text-anchor="middle">{Math.round(pct * 100)}%</text>
</svg>
