<script lang="ts">
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<svelte:head><title>Your account · Receipts</title></svelte:head>

<main class="form-page">
	<h1>{data.welcome ? 'Welcome to Receipts' : 'Your account'}</h1>
	{#if form?.error}<p class="error" role="alert">{form.error}</p>{/if}
	{#if form?.sent}<p class="notice">Sent. Check your inbox (and spam folder).</p>{/if}

	<dl>
		<dt>Public name</dt><dd>{data.displayName}</dd>
		<dt>Email</dt><dd>{data.email} {data.verified ? '(confirmed)' : '(not confirmed yet)'}</dd>
	</dl>

	{#if !data.verified}
		<p>We sent a link to {data.email}. Confirm it to start adding evidence. You can read everything in the meantime.</p>
		<form method="POST" action="?/resend"><button class="secondary">Resend the link</button></form>
	{/if}
</main>

<style>
	dl {
		display: grid;
		grid-template-columns: auto 1fr;
		gap: 6px 16px;
		margin: 0;
	}
	dt {
		color: var(--muted);
	}
	dd {
		margin: 0;
	}
</style>
