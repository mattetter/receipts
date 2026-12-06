<script lang="ts">
	import type { PageProps } from './$types';

	let { form }: PageProps = $props();
</script>

<svelte:head><title>Sign in · Receipts</title></svelte:head>

<main class="form-page">
	<h1>Sign in</h1>
	{#if form?.error}<p class="error" role="alert">{form.error}</p>{/if}
	<form method="POST" class="stack">
		<label class="field">Email
			<input name="email" type="email" autocomplete="email" required value={form?.email ?? ''} />
		</label>
		<label class="field">Password
			<input name="password" type="password" autocomplete="current-password" required />
		</label>
		<button class="primary">Sign in</button>
	</form>
	<p class="muted"><a href="/reset">Forgot your password?</a> · New here? <a href="/signup">Create an account</a></p>
</main>
