<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import { api } from '$lib/reading.svelte';
	import { showToast } from '$lib/toast.svelte';
	import Icon from './Icon.svelte';
	import Sheet from './Sheet.svelte';

	/** Choix du défi annuel (nombre de livres) ou « Pas de défi ». */
	type Props = { open: boolean; year: number; goal: number | null; onclose: () => void };
	let { open, year, goal, onclose }: Props = $props();

	const PRESETS = [12, 20, 24, 30, 40, 52];
	let n = $state(20);
	let busy = $state(false);

	$effect(() => {
		if (open) n = goal ?? 20;
	});

	async function save(g: number | null) {
		busy = true;
		try {
			await api('PUT', '/profil/defi', { year, goal: g });
			showToast({ title: g ? `Défi ${year} : ${g} livres` : 'Défi retiré' });
			onclose();
			await invalidateAll();
		} catch (x) {
			showToast({ tone: 'error', title: 'Échec de l’enregistrement', sub: (x as Error).message });
		} finally {
			busy = false;
		}
	}
</script>

<Sheet {open} label="Mon défi {year}" {onclose}>
	<h3 class="sheet-title">Mon défi {year}</h3>
	<p class="sheet-note" style="margin-top:4px">Combien de livres veux-tu lire cette année ?</p>
	<div class="stepper">
		<button
			type="button"
			aria-label="Moins"
			disabled={n <= 1}
			onclick={() => (n = Math.max(1, n - 1))}>−</button
		>
		<div><b>{n}</b><span>livre{n > 1 ? 's' : ''}</span></div>
		<button
			type="button"
			aria-label="Plus"
			disabled={n >= 1000}
			onclick={() => (n = Math.min(1000, n + 1))}>+</button
		>
	</div>
	<div class="chips-wrap" style="justify-content:center">
		{#each PRESETS as p (p)}
			<button type="button" class="select-chip" class:on={n === p} onclick={() => (n = p)}
				>{p}</button
			>
		{/each}
	</div>
	<p class="sheet-note" style="justify-content:center">
		<Icon name="target" />Soit environ {(n / 12).toLocaleString('fr-FR', {
			maximumFractionDigits: 1
		})}
		livre{n / 12 >= 2 ? 's' : ''} par mois.
	</p>
	<button class="btn btn-primary" type="button" disabled={busy} onclick={() => save(n)}
		>Enregistrer</button
	>
	{#if goal}
		<button class="btn btn-link" type="button" disabled={busy} onclick={() => save(null)}
			>Pas de défi cette année</button
		>
	{/if}
</Sheet>
