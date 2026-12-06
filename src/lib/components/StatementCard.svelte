<!-- One statement on a hub: its band, what it says, how it was measured, and its sources. -->
<script lang="ts">
	import BandPill from './BandPill.svelte';
	import type { StatementView } from '#lib/server/hubPage.ts';

	let { s }: { s: StatementView } = $props();
	const STATUS: Record<string, string> = { provisional: 'Early figure', disputed: 'Disputed', superseded: 'Superseded', retracted: 'Retracted' };
</script>

<article id="s-{s.id}" class="card" class:faded={s.status === 'superseded' || s.status === 'retracted'}>
	<div class="row">
		<BandPill band={s.band} />
		{#if STATUS[s.status]}<span class="status">{STATUS[s.status]}</span>{/if}
		{#if s.unchecked}<span class="tag">Not checked yet</span>{/if}
		{#if s.checked}<span class="tag">Checked</span>{/if}
		{#if s.relevance}<span class="tag">{s.relevance}</span>{/if}
	</div>
	<p class="text"><a class="statement-link" href="/s/{s.id}">{s.text}</a></p>
	{#if s.measure}<span class="chip measure">{s.measure}</span>{/if}
	{#if s.reason}<p class="reason">{s.reason}</p>{/if}
	{#if s.sourceLine}
		<details>
			<summary class="muted">{s.sourceLine}</summary>
			<ul>
				{#each s.sources as src (src.url)}
					<li>
						<span class="muted">{src.label}:</span>
						<a href={src.url} rel="noopener nofollow" target="_blank">{src.title ?? src.url}</a>
						{#if src.publisher}<span class="muted">({src.publisher})</span>{/if}
					</li>
				{/each}
			</ul>
		</details>
	{:else}
		<p class="muted">No sources yet.</p>
	{/if}
</article>

<style>
	article {
		padding: 16px;
		display: flex;
		flex-direction: column;
		gap: 8px;
	}
	/* The statement you just added (the page opens at #s-<id>). */
	article:target {
		border-color: var(--blue);
		box-shadow: 0 0 0 3px var(--blue-soft);
	}
	.statement-link {
		color: inherit;
		text-decoration: none;
	}
	.statement-link:hover {
		text-decoration: underline;
	}
	.faded {
		opacity: 0.8;
	}
	.row {
		display: flex;
		flex-wrap: wrap;
		gap: 6px;
		align-items: center;
	}
	.text {
		font-size: 16px;
		line-height: 1.45;
	}
	.measure {
		align-self: flex-start;
	}
	.reason {
		font-size: 14px;
		color: var(--ink-2);
	}
	.status {
		font-size: 12px;
		font-weight: 600;
		padding: 3px 8px;
		border-radius: 6px;
		background: #fdecd8;
		color: #7c2d12;
	}
	summary {
		cursor: pointer;
	}
	ul {
		margin: 6px 0 0;
		padding-left: 18px;
		font-size: 14px;
	}
</style>
