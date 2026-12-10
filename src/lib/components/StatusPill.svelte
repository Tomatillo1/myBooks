<script lang="ts">
	import { STATUS_META, type Status } from '$lib/books';
	let { status, small = false }: { status: Status; small?: boolean } = $props();
</script>

<span class="pill" class:small style:background={STATUS_META[status].color}
	>{STATUS_META[status].label}</span
>
