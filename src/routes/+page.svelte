<script lang="ts">
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head>
	<title>Receipts</title>
</svelte:head>

<main>
	<h1>Receipts</h1>
	<p>Sourced evidence for contested questions. Under construction.</p>

	{#if data.db.ok}
		<p class="ok">Database connected. Server time: {data.db.time}</p>
		<p class="muted">{data.db.version}</p>
	{:else}
		<p class="err">Database not reachable: {data.db.error}</p>
	{/if}
</main>

<style>
	main {
		max-width: 40rem;
		margin: 4rem auto;
		padding: 0 1rem;
		font-family: system-ui, sans-serif;
		line-height: 1.5;
	}
	.ok {
		color: #1a7f37;
	}
	.err {
		color: #c62828;
	}
	.muted {
		color: #666;
		font-size: 0.85rem;
	}
</style>
