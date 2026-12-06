<!-- One side of a hub (Answer, Supports, Challenges, Context): its band, the reason, and its statements.
     Weak statements fold away under a button so the best evidence leads. -->
<script lang="ts">
	import BandPill from './BandPill.svelte';
	import StatementCard from './StatementCard.svelte';
	import type { SideView } from '#lib/server/hubPage.ts';

	let { title, side, addHref, quiet = false }: { title: string; side: SideView; addHref: string; quiet?: boolean } = $props();
	const shown = $derived(side.statements.filter((s) => s.band === 'strong' || s.band === 'moderate'));
	const weaker = $derived(side.statements.filter((s) => s.band === 'weak' || s.band === 'none'));
	// If nothing reaches Moderate, show the weak ones openly rather than hiding everything.
	const lead = $derived(shown.length ? shown : weaker);
	const folded = $derived(shown.length ? weaker : []);
</script>

<section>
	<div class="head" class:quiet>
		<h2>{title}</h2>
		<BandPill band={side.band} />
	</div>
	<div class="summary">
		<span class="reason">{side.reason}</span>
		<span class="muted">{side.statements.length} statement{side.statements.length === 1 ? '' : 's'} · <a href={addHref}>Add a statement</a></span>
	</div>
	{#each lead as s (s.id)}<StatementCard {s} />{/each}
	{#if folded.length}
		<details>
			<summary>+ {folded.length} weaker statement{folded.length === 1 ? '' : 's'}</summary>
			<div class="stack">{#each folded as s (s.id)}<StatementCard {s} />{/each}</div>
		</details>
	{/if}
</section>

<style>
	section,
	.stack {
		display: flex;
		flex-direction: column;
		gap: 12px;
	}
	.stack {
		margin-top: 12px;
	}
	.head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
		padding-bottom: 8px;
		border-bottom: 2px solid var(--ink);
	}
	.head.quiet {
		border-bottom-color: #8a8a85;
	}
	h2 {
		font-size: 19px;
	}
	.summary {
		display: flex;
		flex-direction: column;
		gap: 4px;
	}
	.reason {
		font-size: 14px;
		color: var(--ink-2);
	}
	summary {
		cursor: pointer;
		font-size: 14px;
		padding: 12px 16px;
		border-radius: 10px;
		border: 1px solid var(--line);
		color: var(--ink-2);
	}
</style>
