<script lang="ts">
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head><title>Confirm email · Receipts</title></svelte:head>

<main class="form-page">
	{#if data.ok}
		<h1>Email confirmed</h1>
		<p>You can now add statements and sources. <a href="/">Find a question</a></p>
	{:else}
		<h1>That link didn't work</h1>
		<p>It may have expired (links last 24 hours) or already been used. Sign in and send a new one from <a href="/account">your account page</a>.</p>
	{/if}
</main>
