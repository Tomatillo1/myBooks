<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import Icon from './Icon.svelte';

	type Props = { notifications?: number };
	let { notifications = 0 }: Props = $props();
	const path = $derived(page.url.pathname);

	// Onglet actif : la Bibliothèque couvre aussi ses sous-pages (dossiers, sagas…)
	const active = $derived({
		lib: !['/explorer', '/scanner', '/amis', '/u/', '/profil'].some((p) => path.startsWith(p)),
		exp: path.startsWith('/explorer'),
		amis: path.startsWith('/amis') || path.startsWith('/u/'),
		profil: path.startsWith('/profil')
	});
</script>

<nav class="navbar" aria-label="Navigation principale">
	<a
		class="nav-item"
		class:active={active.lib}
		href={resolve('/')}
		aria-current={active.lib ? 'page' : undefined}
	>
		<Icon name="books" fill={active.lib} />Bibliothèque
	</a>
	<a
		class="nav-item"
		class:active={active.exp}
		href={resolve('/explorer')}
		aria-current={active.exp ? 'page' : undefined}
	>
		<Icon name="search" fill={active.exp} />Explorer
	</a>
	<a class="nav-item center" href={resolve('/scanner')} aria-label="Scanner un livre">
		<span class="bubble"><Icon name="barcode" /></span>
	</a>
	<a
		class="nav-item"
		class:active={active.amis}
		href={resolve('/amis')}
		aria-current={active.amis ? 'page' : undefined}
	>
		<Icon name="users" fill={active.amis} />{#if notifications}<span class="badge"
				>{notifications}</span
			>{/if}Amis
	</a>
	<a
		class="nav-item"
		class:active={active.profil}
		href={resolve('/profil')}
		aria-current={active.profil ? 'page' : undefined}
	>
		<Icon name="user-circle" fill={active.profil} />Profil
	</a>
</nav>
