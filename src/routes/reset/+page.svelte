<script lang="ts">
	import type { PageProps } from './$types';

	let { form }: PageProps = $props();
</script>

<svelte:head><title>Reset password · Receipts</title></svelte:head>

<main class="form-page">
	<h1>Reset your password</h1>
	{#if form?.sent}
		<p class="notice">If there's an account for that email, we've sent a link. It works for 1 hour.</p>
	{:else}
		{#if form?.error}<p class="error" role="alert">{form.error}</p>{/if}
		<form method="POST" class="stack">
			<label class="field">Email
				<input name="email" type="email" autocomplete="email" required />
			</label>
			<button class="primary">Send a reset link</button>
		</form>
	{/if}
</main>
