<script lang="ts">
	import BandPill from '#lib/components/BandPill.svelte';
	import SideColumn from '#lib/components/SideColumn.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const isClaim = $derived(data.hub.kind === 'claim');
	const add = (side: string) => `/q/${data.hub.slug}/add?side=${side}`;
</script>

<svelte:head>
	<title>{data.hub.text} · Receipts</title>
</svelte:head>

<main class:wide={isClaim}>
	<section class="intro">
		<div class="meta">
			<span class="kind" class:claim={isClaim}>{isClaim ? 'Claim' : 'Question'}</span>
			{#if data.topics.length}<span>·</span><span>Topic: {data.topics.join(', ')}</span>{/if}
		</div>
		<h1>{isClaim ? `"${data.hub.text}"` : data.hub.text}</h1>
		{#if data.hub.summary}<p class="summary">{data.hub.summary}</p>{/if}
		{#if data.overall}
			<div class="overall">
				<BandPill band={data.overall.band} prefix="Overall: " />
				<span>{data.overall.reason}</span>
			</div>
		{/if}
		<p class="muted">
			Receipts doesn't rule on {isClaim ? 'claims' : 'questions'}. It shows how well each {isClaim ? 'side' : 'part'} is
			supported by sourced statements, so you can judge for yourself.
		</p>
	</section>

	{#if data.parts.length}
		<section class="block">
			<h2>Coverage: {data.parts.length} parts</h2>
			<div class="parts">
				{#each data.parts as p (p.slug)}
					<a class="card part" href="/q/{p.slug}">
						<BandPill band={p.band} />
						<span class="part-title">{p.text}</span>
						<span class="reason">{p.reason}</span>
					</a>
				{/each}
			</div>
		</section>
	{/if}

	{#if data.sides.kind === 'question'}
		<div class="columns">
			<SideColumn title="Answer" side={data.sides.answer} addHref={add('answer')} />
			<SideColumn title="Context" side={data.sides.context} addHref={add('context')} quiet />
		</div>
	{:else}
		<div class="columns three">
			<SideColumn title="Supports" side={data.sides.supports} addHref={add('supports')} />
			<SideColumn title="Challenges" side={data.sides.challenges} addHref={add('challenges')} />
			<SideColumn title="Context" side={data.sides.context} addHref={add('context')} quiet />
		</div>
	{/if}

	<section class="card cta">
		<div>
			<p class="cta-title">Have better evidence?</p>
			<p class="muted">Add a sourced statement. It's scored by its source, not by who added it.</p>
		</div>
		<a class="button" href={add(isClaim ? 'supports' : 'answer')}>Add a statement</a>
	</section>

	{#if data.related.length}
		<section class="block">
			<h2>Related</h2>
			<ul class="related">
				{#each data.related as r (r.slug)}<li><a href="/q/{r.slug}">{r.text}</a></li>{/each}
			</ul>
		</section>
	{/if}
</main>

<style>
	main {
		max-width: 1040px;
		margin: 0 auto;
		padding: 32px 24px 64px;
		display: flex;
		flex-direction: column;
		gap: 32px;
	}
	main.wide {
		max-width: 1160px;
	}
	.intro,
	.block {
		display: flex;
		flex-direction: column;
		gap: 12px;
	}
	.meta {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
		font-size: 13px;
		color: var(--muted);
	}
	.kind {
		font-weight: 600;
		text-transform: uppercase;
		letter-spacing: 0.06em;
		color: var(--blue);
	}
	.kind.claim {
		color: var(--claim);
	}
	h1 {
		font-size: 34px;
		line-height: 1.2;
	}
	h2 {
		font-size: 20px;
	}
	.summary {
		font-size: 17px;
		color: var(--ink-2);
		max-width: 760px;
	}
	.overall {
		display: flex;
		flex-wrap: wrap;
		gap: 10px;
		align-items: center;
		font-size: 15px;
		color: var(--ink-2);
	}
	.parts {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
		gap: 16px;
	}
	.part {
		padding: 18px;
		display: flex;
		flex-direction: column;
		gap: 10px;
		align-items: flex-start;
		text-decoration: none;
		color: inherit;
	}
	.part-title {
		font-size: 17px;
		font-weight: 600;
	}
	.reason {
		font-size: 14px;
		color: var(--ink-2);
	}
	.columns {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(300px, 1fr));
		gap: 24px;
		align-items: start;
	}
	.cta {
		padding: 20px;
		display: flex;
		flex-wrap: wrap;
		gap: 16px;
		align-items: center;
		justify-content: space-between;
		border-style: dashed;
		border-color: #8a8a85;
	}
	.cta-title {
		font-size: 17px;
		font-weight: 600;
	}
	.button {
		font-size: 15px;
		font-weight: 600;
		padding: 12px 18px;
		border-radius: 8px;
		background: var(--blue);
		color: #fff;
		text-decoration: none;
	}
	.related {
		margin: 0;
		padding: 0;
		list-style: none;
		display: flex;
		flex-direction: column;
		gap: 8px;
		font-size: 16px;
	}
</style>
