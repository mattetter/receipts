<script lang="ts">
	import BandPill from '#lib/components/BandPill.svelte';
	import { bandOf } from '#lib/scoring/score.ts';
	import { recognize, SOURCE_LABEL } from '#lib/sources/recognize.ts';
	import { untrack } from 'svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	// The form remembers what was typed if the server sends it back with problems. A failed
	// submit reloads the page, so reading these once at the start is all that's needed.
	const v: Record<string, string> = untrack(() => form?.values ?? {});
	const problems: Record<string, string> = untrack(() => form?.problems ?? {});
	let url = $state(v.url ?? '');
	let text = $state(v.text ?? '');
	let quote = $state(v.quote ?? '');
	let series = $state(v.measureSeries ?? '');
	let start = $state(v.measureStart ?? '');
	let end = $state(v.measureEnd ?? '');
	let side = $state(v.side || untrack(() => data.side));

	const SIDE_LABEL: Record<string, string> = { answer: 'an answer', context: 'context', supports: 'support', challenges: 'a challenge' };
	const source = $derived(recognize(url));
	const hasNumber = $derived(/\d/.test(text));
	// What the new statement will score before anyone checks it: source type × "not checked yet".
	const previewBand = $derived(source ? bandOf(data.rules.tiers[source.tier].weight * data.rules.defaultFit, data.rules) : 'none');
	const months = (m: string) => (m ? new Date(m + '-15').toLocaleString('en-US', { month: 'short', year: 'numeric' }) : '');
	const measureChip = $derived([series, start && end ? `${months(start)} to ${months(end)}` : ''].filter(Boolean).join(' · '));
</script>

<svelte:head><title>Add a statement · Receipts</title></svelte:head>

<main>
	<section class="intro">
		<a href="/q/{data.hub.slug}">Back to: {data.hub.text}</a>
		<h1>Add a statement</h1>
		<p>Adding to <b>{data.hub.text}</b> as <b>{SIDE_LABEL[side]}</b>. Start with where it comes from.</p>
	</section>

	{#if !data.confirmed}
		<p class="notice">Confirm your email address before adding evidence. The link is in your inbox, or <a href="/account">send a new one</a>.</p>
	{:else}
		{#if problems.form}<p class="error" role="alert">{problems.form}</p>{/if}
		{#if Object.keys(problems).length && !problems.form}<p class="error" role="alert">Fix the highlighted fields below.</p>{/if}

		<form method="POST" class="steps">
			<section class="card step">
				<h2>1. Source</h2>
				<label class="field">Link to the source
					<input name="url" type="url" required placeholder="https://" bind:value={url} aria-invalid={!!problems.url} />
				</label>
				{#if problems.url}<p class="problem">{problems.url}</p>{/if}
				{#if source}
					<div class="recognized">
						<span class="type {source.tier}">{SOURCE_LABEL[source.tier]}</span>
						<span>{source.publisher ?? source.host}</span>
						{#if !source.known}<span class="hint">Not on our list of recognized sources yet, so it counts as the lowest type for now.</span>{/if}
					</div>
				{/if}
				<label class="field">Title of the page <span class="hint">Optional. Helps people find the figure.</span>
					<input name="sourceTitle" maxlength="300" value={v.sourceTitle ?? ''} />
				</label>
				<label class="field">Data series <span class="hint">Optional.</span>
					<select name="datasetId" value={v.datasetId ?? ''}>
						<option value="">None, or not sure</option>
						{#each data.datasets as d (d.id)}<option value={d.id}>{d.name}</option>{/each}
					</select>
				</label>
				<p class="hint">Citations of the same data series count as one piece of evidence, so this keeps the score honest.</p>
			</section>

			<section class="card step">
				<h2>2. Exact quote</h2>
				<label class="field">Copy the words or number exactly as they appear on the page
					<textarea name="quote" rows="2" maxlength="1000" placeholder="e.g. the table row or sentence that holds the figure" bind:value={quote} aria-invalid={!!problems.quote}></textarea>
				</label>
				{#if problems.quote}<p class="problem">{problems.quote}</p>{/if}
				<p class="hint">{hasNumber ? 'Required: your statement has a number.' : 'Required when your statement has a number.'} It's how anyone can check that the source says it.</p>
			</section>

			<section class="card step">
				<h2>3. Your statement</h2>
				<label class="field">One sentence
					<textarea name="text" rows="2" required maxlength="280" bind:value={text} aria-invalid={!!problems.text}></textarea>
				</label>
				{#if problems.text}<p class="problem">{problems.text}</p>{/if}
				<div class="row hint"><span>Tip: say what was measured, not what it means.</span><span>{text.length} / 280</span></div>
			</section>

			<section class="card step">
				<h2>4. What was measured</h2>
				<p class="hint">{hasNumber ? 'Your statement has a number. "Not sure" is fine: leave blanks.' : 'Optional. Fill this in if your statement has a number.'}</p>
				<div class="grid">
					<label class="field">Measure <input name="measureSeries" maxlength="120" placeholder="e.g. CPI-U, all items" bind:value={series} /></label>
					<label class="field">From <input name="measureStart" type="month" bind:value={start} /></label>
					<label class="field">To <input name="measureEnd" type="month" bind:value={end} /></label>
				</div>
				{#if problems.measure}<p class="problem">{problems.measure}</p>{/if}
			</section>

			<section class="card step">
				<h2>5. How it fits</h2>
				{#if data.sides.length > 1}
					<fieldset>
						<legend>It is…</legend>
						{#each data.sides as s (s)}
							<label class="choice"><input type="radio" name="side" value={s} bind:group={side} /> {SIDE_LABEL[s]}</label>
						{/each}
					</fieldset>
				{/if}
				<fieldset>
					<legend>How directly does it bear on "{data.hub.text}"?</legend>
					<label class="choice"><input type="radio" name="relevance" value="directly" checked={(v.relevance ?? 'directly') === 'directly'} /> Directly</label>
					<label class="choice"><input type="radio" name="relevance" value="partly" checked={v.relevance === 'partly'} /> Partly</label>
					<label class="choice"><input type="radio" name="relevance" value="background" checked={v.relevance === 'background'} /> Background</label>
				</fieldset>
				<div class="grid">
					<label class="field">Topic
						<select name="topicId" value={v.topicId ?? ''}>
							<option value="">None</option>
							{#each data.topics as tp (tp.id)}<option value={String(tp.id)}>{tp.name}</option>{/each}
						</select>
					</label>
					<label class="field">Or a new topic <input name="newTopic" maxlength="40" value={v.newTopic ?? ''} /></label>
				</div>
				{#if problems.topic}<p class="problem">{problems.topic}</p>{/if}
			</section>

			<section class="preview">
				<h2>Preview</h2>
				<article class="card">
					<div class="row-left">
						<BandPill band={previewBand} />
						<span class="tag">Not checked yet</span>
					</div>
					<p class="text">{text || 'Your statement appears here.'}</p>
					{#if measureChip}<span class="chip">{measureChip}</span>{/if}
					{#if source}<span class="muted">{SOURCE_LABEL[source.tier]}: {source.publisher ?? source.host}</span>{/if}
				</article>
				<p class="hint">New statements start as "not checked yet". When someone confirms the source says it, the band can rise.</p>
			</section>

			<div class="row-left">
				<button class="primary">Publish statement</button>
				<span class="hint">Publishes right away. Every edit is kept in its history.</span>
			</div>
		</form>
	{/if}
</main>

<style>
	main {
		max-width: 760px;
		margin: 0 auto;
		padding: 32px 24px 72px;
		display: flex;
		flex-direction: column;
		gap: 24px;
	}
	.intro {
		display: flex;
		flex-direction: column;
		gap: 6px;
		font-size: 15px;
	}
	h1 {
		font-size: 30px;
	}
	h2 {
		font-size: 18px;
	}
	.steps {
		display: flex;
		flex-direction: column;
		gap: 20px;
	}
	.step {
		padding: 20px;
		display: flex;
		flex-direction: column;
		gap: 12px;
	}
	.field input,
	.field select,
	.field textarea {
		font: inherit;
		font-size: 16px;
		padding: 10px 12px;
		border: 1px solid var(--line-2);
		border-radius: 8px;
		background: var(--card);
	}
	.field textarea {
		resize: vertical;
	}
	[aria-invalid='true'] {
		border-color: #b42318 !important;
	}
	.problem {
		color: #b42318;
		font-size: 14px;
	}
	.recognized {
		display: flex;
		flex-wrap: wrap;
		gap: 10px;
		align-items: center;
		padding: 12px;
		background: var(--paper);
		border-radius: 8px;
		font-size: 14px;
	}
	.type {
		font-weight: 600;
		padding: 3px 8px;
		border-radius: 6px;
		background: #f0f0ec;
	}
	.type.primary,
	.type.peer_reviewed {
		background: var(--blue);
		color: #fff;
	}
	.type.secondary {
		background: var(--blue-soft);
		color: var(--blue-dark);
	}
	.grid {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
		gap: 12px;
	}
	fieldset {
		border: 0;
		margin: 0;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: 8px;
	}
	legend {
		font-size: 14px;
		font-weight: 600;
		margin-bottom: 8px;
	}
	.choice {
		display: flex;
		gap: 10px;
		align-items: center;
		font-size: 16px;
	}
	.row {
		display: flex;
		justify-content: space-between;
		gap: 8px;
	}
	.row-left {
		display: flex;
		flex-wrap: wrap;
		gap: 10px;
		align-items: center;
	}
	.preview {
		display: flex;
		flex-direction: column;
		gap: 10px;
	}
	.preview article {
		padding: 16px;
		display: flex;
		flex-direction: column;
		gap: 8px;
	}
	.preview .chip {
		align-self: flex-start;
	}
	.text {
		font-size: 16px;
		line-height: 1.45;
	}
</style>
