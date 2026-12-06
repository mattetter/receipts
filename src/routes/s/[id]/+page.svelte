<script lang="ts">
	import BandPill from '#lib/components/BandPill.svelte';
	import { page } from '$app/state';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	// What the server sent back after a form was submitted (or nothing).
	type Result = { action?: string; citationId?: string; error?: string; done?: string; problems?: Record<string, string>; values?: Record<string, string> };
	const result = $derived((form ?? {}) as Result);
	const STATUS: Record<string, string> = { current: 'Current', provisional: 'Early figure', disputed: 'Disputed', superseded: 'Superseded', retracted: 'Retracted' };
	const date = (d: Date | string) => new Date(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
	const signInHref = $derived(`/signin?next=${encodeURIComponent(page.url.pathname)}`);

	function checkStatus(c: (typeof data.citations)[number]) {
		if (!c.checks.length) return 'Not checked yet';
		if (c.fit === 1) return `Checked: supports it (${c.checks.length} check${c.checks.length > 1 ? 's' : ''})`;
		if (c.fit === 0) return "Checked: doesn't support it";
		return `Checked: partly supports it (fit ${c.fit?.toFixed(2)})`;
	}
</script>

<svelte:head><title>{data.statement.text} · Receipts</title></svelte:head>

<main>
	<div class="content">
		<section class="block">
			<span class="eyebrow">Statement</span>
			<h1>{data.statement.text}</h1>
			<div class="row">
				<BandPill band={data.statement.band} />
				{#if data.statement.measure}<span class="chip">{data.statement.measure}</span>{/if}
				<span class="tag">Status: {STATUS[data.statement.status]}</span>
			</div>
			<p class="reason">{data.statement.reason}</p>
		</section>

		<section class="block" id="sources">
			<h2>Sources ({data.citations.length})</h2>
			{#each data.citations as c (c.id)}
				<article class="card citation" id="c-{c.id}">
					<div class="row">
						<span class="type {c.tier}">{c.label}</span>
						<a class="name" href={c.url} rel="noopener nofollow" target="_blank">{c.name}</a>
					</div>
					{#if c.quote}<blockquote>Quoted: “{c.quote}”</blockquote>{:else}<p class="muted">No quote given.</p>{/if}
					<div class="meta">
						<span class:checked={c.checks.length > 0}>{checkStatus(c)}</span>
						{#if c.dataset}<span>Data series: {c.dataset}</span>{/if}
						<span>Added {date(c.addedAt)} by {c.addedBy}</span>
					</div>

					{#if c.checks.length}
						<ul class="checks">
							{#each c.checks as k}
								<li><b>{k.by}</b>: {k.verdict}{#if k.note} · “{k.note}”{/if} <span class="muted">({date(k.at)})</span></li>
							{/each}
						</ul>
					{/if}

					{#if result.action === 'check' && result.citationId === c.id}
						{#if result.error}<p class="error" role="alert">{result.error}</p>{/if}
						{#if result.done}<p class="notice">{result.done}</p>{/if}
					{/if}

					{#if !data.viewer}
						<p class="muted"><a href={signInHref}>Sign in</a> to check this source.</p>
					{:else if !c.canCheck}
						<p class="muted">You added this source, so someone else needs to check it.</p>
					{:else if !data.viewer.confirmed}
						<p class="muted">Confirm your email to check sources.</p>
					{:else}
						<details open={result.action === 'check' && result.citationId === c.id && !!result.error}>
							<summary>{c.ownCheck ? 'Change your check' : 'Check this source'}</summary>
							<form method="POST" action="?/check" class="check-form">
								<input type="hidden" name="citationId" value={c.id} />
								<p class="hint">Open the source and find the quote. Then: does it say what the statement says?</p>
								<label class="choice"><input type="radio" name="verdict" value="supports" checked={c.ownCheck === 'supports'} required /> Supports it</label>
								<label class="choice"><input type="radio" name="verdict" value="partly" checked={c.ownCheck === 'partly'} /> Partly (close, but not exactly what it says)</label>
								<label class="choice"><input type="radio" name="verdict" value="does_not_support" checked={c.ownCheck === 'does_not_support'} /> Doesn't support it</label>
								<label class="choice"><input type="radio" name="verdict" value="quote_missing" checked={c.ownCheck === 'quote_missing'} /> The quote isn't on the page</label>
								<label class="field">Note <span class="hint">Required if it doesn't support it. Shown publicly with your name.</span>
									<input name="note" maxlength="500" />
								</label>
								<button class="primary">Save check</button>
							</form>
						</details>
					{/if}
				</article>
			{/each}
		</section>

		{#if data.builtFrom.length || data.usedToBuild.length}
			<section class="block">
				<h2>Connections</h2>
				<div class="card connections">
					{#if data.builtFrom.length}
						<b>Built from</b>
						{#each data.builtFrom as l (l.id)}<a href="/s/{l.id}">{l.text}</a>{/each}
						{#if data.builtFrom.some((l) => l.kind === 'derived_from')}<span class="muted">A comparison: only as strong as its weaker half.</span>{/if}
					{/if}
					{#if data.usedToBuild.length}
						<b>Used to build</b>
						{#each data.usedToBuild as l (l.id)}<a href="/s/{l.id}">{l.text}</a>{/each}
					{/if}
				</div>
			</section>
		{/if}

		<section class="block">
			<h2>Used on ({data.usedOn.length})</h2>
			<ul class="used">
				{#each data.usedOn as u (u.slug)}
					<li><a href="/q/{u.slug}">{u.kind === 'claim' ? `"${u.text}"` : u.text}</a> <span class="eyebrow small">{u.label}</span></li>
				{/each}
			</ul>
		</section>

		<section class="block" id="add-source">
			<h2>Add a source</h2>
			<p class="muted">Another independent source makes this statement stronger. Sources from the same data series count once.</p>
			{#if result.action === 'addSource'}
				{#if result.error}<p class="error" role="alert">{result.error}</p>{/if}
				{#if result.done}<p class="notice">{result.done}</p>{/if}
			{/if}
			{#if !data.viewer}
				<p><a href={signInHref}>Sign in</a> to add a source.</p>
			{:else if !data.viewer.confirmed}
				<p class="muted">Confirm your email to add sources.</p>
			{:else}
				{@const v = result.action === 'addSource' && !result.done ? (result.values ?? {}) : {}}
				{@const p = result.problems ?? {}}
				<form method="POST" action="?/addSource" class="card add-form">
					<label class="field">Link to the source
						<input name="url" type="url" required placeholder="https://" value={v.url ?? ''} aria-invalid={!!p.url} />
					</label>
					{#if p.url}<p class="problem">{p.url}</p>{/if}
					<label class="field">Title of the page <span class="hint">Optional.</span><input name="sourceTitle" maxlength="300" value={v.sourceTitle ?? ''} /></label>
					<label class="field">Exact quote <span class="hint">{data.statement.hasNumber ? 'Required: the statement has a number.' : 'The words that support the statement.'}</span>
						<textarea name="quote" rows="2" maxlength="1000" aria-invalid={!!p.quote}>{v.quote ?? ''}</textarea>
					</label>
					{#if p.quote}<p class="problem">{p.quote}</p>{/if}
					<label class="field">Data series <span class="hint">Optional.</span>
						<select name="datasetId" value={v.datasetId ?? ''}>
							<option value="">None, or not sure</option>
							{#each data.datasets as d (d.id)}<option value={d.id}>{d.name}</option>{/each}
						</select>
					</label>
					<button class="primary">Add source</button>
				</form>
			{/if}
		</section>

		<p class="muted">Created {date(data.statement.createdAt)} by {data.statement.author}.</p>
	</div>

	<aside class="card">
		<b>Improve this statement</b>
		<a class="button" href="#add-source">Add a source</a>
		<a class="button secondary-link" href="#sources">Check a source</a>
		<span class="muted">Editing the wording and marking a statement disputed are coming next. Every change is logged.</span>
	</aside>
</main>

<style>
	main {
		max-width: 1040px;
		margin: 0 auto;
		padding: 32px 24px 72px;
		display: flex;
		flex-wrap: wrap;
		gap: 32px;
		align-items: flex-start;
	}
	.content {
		flex: 999 1 560px;
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: 28px;
	}
	.block {
		display: flex;
		flex-direction: column;
		gap: 12px;
	}
	.eyebrow {
		font-size: 13px;
		font-weight: 600;
		text-transform: uppercase;
		letter-spacing: 0.06em;
		color: var(--muted);
	}
	.eyebrow.small {
		font-size: 12px;
	}
	h1 {
		font-size: 28px;
		line-height: 1.3;
		font-weight: 600;
	}
	h2 {
		font-size: 20px;
	}
	.row {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
		align-items: center;
	}
	.reason {
		font-size: 16px;
		color: var(--ink-2);
	}
	.citation {
		padding: 16px;
		display: flex;
		flex-direction: column;
		gap: 8px;
	}
	.citation:target {
		border-color: var(--blue);
	}
	.type {
		font-size: 12px;
		font-weight: 600;
		padding: 3px 8px;
		border-radius: 6px;
		background: #f0f0ec;
		color: var(--ink-2);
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
	.name {
		font-weight: 600;
		font-size: 16px;
		overflow-wrap: anywhere;
	}
	blockquote {
		margin: 0;
		font-size: 14px;
		color: var(--ink-2);
		padding: 10px 12px;
		background: var(--paper);
		border-radius: 6px;
	}
	.meta {
		display: flex;
		flex-wrap: wrap;
		gap: 14px;
		font-size: 13px;
		color: var(--muted);
	}
	.checked {
		color: var(--blue-dark);
		font-weight: 600;
	}
	.checks {
		margin: 0;
		padding-left: 18px;
		font-size: 14px;
	}
	summary {
		cursor: pointer;
		font-size: 14px;
		color: var(--blue);
	}
	.check-form,
	.add-form {
		display: flex;
		flex-direction: column;
		gap: 10px;
		margin-top: 10px;
	}
	.add-form {
		padding: 16px;
		margin-top: 0;
	}
	.choice {
		display: flex;
		gap: 10px;
		align-items: center;
		font-size: 15px;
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
	.check-form button,
	.add-form button {
		align-self: flex-start;
	}
	.problem {
		color: #b42318;
		font-size: 14px;
	}
	[aria-invalid='true'] {
		border-color: #b42318 !important;
	}
	.connections {
		padding: 16px;
		display: flex;
		flex-direction: column;
		gap: 8px;
		font-size: 15px;
	}
	.used {
		margin: 0;
		padding: 0;
		list-style: none;
		display: flex;
		flex-direction: column;
		gap: 8px;
		font-size: 15px;
	}
	aside {
		flex: 1 1 240px;
		display: flex;
		flex-direction: column;
		gap: 10px;
		padding: 18px;
		position: sticky;
		top: 16px;
	}
	.button {
		font-size: 15px;
		font-weight: 600;
		padding: 12px 16px;
		border-radius: 8px;
		background: var(--blue);
		color: #fff;
		text-decoration: none;
		text-align: center;
	}
	.secondary-link {
		background: transparent;
		color: var(--ink);
		border: 1px solid var(--line-2);
		font-weight: 400;
	}
</style>
