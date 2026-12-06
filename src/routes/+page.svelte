<script lang="ts">
	import BandPill from '#lib/components/BandPill.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const questions = $derived(data.hubs.filter((h) => h.kind === 'question'));
	const claims = $derived(data.hubs.filter((h) => h.kind === 'claim'));
</script>

<svelte:head>
	<title>Receipts</title>
</svelte:head>

<main>
	<section class="intro">
		<h1>Don't argue with me. Argue with the data.</h1>
		<p>
			Sourced statements on contested questions, scored by the quality of their sources, never by how many
			there are. Receipts doesn't rule on anything; it shows how well each side is supported.
		</p>
	</section>

	<section class="list">
		<h2>Questions</h2>
		{#each questions as h (h.slug)}
			<a class="card item" href="/q/{h.slug}">
				<span>{h.text}</span>
				{#if h.bands.overall}<BandPill band={h.bands.overall} />{/if}
			</a>
		{/each}
	</section>

	{#if claims.length}
		<section class="list">
			<h2>Claims</h2>
			{#each claims as h (h.slug)}
				<a class="card item" href="/q/{h.slug}">
					<span>"{h.text}"</span>
					<span class="sides">
						{#if h.bands.supports}<BandPill band={h.bands.supports} prefix="Supports: " />{/if}
						{#if h.bands.challenges}<BandPill band={h.bands.challenges} prefix="Challenges: " />{/if}
					</span>
				</a>
			{/each}
		</section>
	{/if}
</main>

<style>
	main {
		max-width: 820px;
		margin: 0 auto;
		padding: 40px 24px 64px;
		display: flex;
		flex-direction: column;
		gap: 32px;
	}
	.intro {
		display: flex;
		flex-direction: column;
		gap: 10px;
	}
	h1 {
		font-size: 32px;
		line-height: 1.2;
	}
	.intro p {
		font-size: 17px;
		color: var(--ink-2);
	}
	.list {
		display: flex;
		flex-direction: column;
		gap: 10px;
	}
	h2 {
		font-size: 20px;
	}
	.item {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 16px;
		padding: 14px 18px;
		color: var(--ink);
		text-decoration: none;
		font-size: 16px;
	}
	.item:hover {
		border-color: var(--line-2);
	}
	.sides {
		display: flex;
		flex-direction: column;
		gap: 4px;
		align-items: flex-end;
	}
</style>
