<script lang="ts">
	import { PASSWORD_MIN } from '#lib/auth/rules.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<svelte:head><title>Choose a new password · Receipts</title></svelte:head>

<main class="form-page">
	<h1>Choose a new password</h1>
	{#if !data.valid}
		<p>This link has expired (links last 1 hour) or was already used. <a href="/reset">Ask for a new one.</a></p>
	{:else}
		{#if form?.error}<p class="error" role="alert">{form.error}</p>{/if}
		<form method="POST" class="stack">
			<label class="field">New password <span class="hint">At least {PASSWORD_MIN} characters.</span>
				<input name="password" type="password" autocomplete="new-password" required minlength={PASSWORD_MIN} />
			</label>
			<button class="primary">Save and sign in</button>
		</form>
	{/if}
</main>
