<script lang="ts">
	import { PASSWORD_MIN } from '#lib/auth/rules.ts';
	import type { PageProps } from './$types';

	let { form }: PageProps = $props();
</script>

<svelte:head><title>Create an account · Receipts</title></svelte:head>

<main class="form-page">
	<h1>Create an account</h1>
	<p class="muted">Reading is free and needs no account. An account lets you add statements and sources.</p>
	{#if form?.error}<p class="error" role="alert">{form.error}</p>{/if}
	<form method="POST" class="stack">
		<label class="field">Email
			<input name="email" type="email" autocomplete="email" required value={form?.email ?? ''} />
		</label>
		<label class="field">Public name <span class="hint">Shown next to what you add.</span>
			<input name="displayName" autocomplete="nickname" required minlength="2" maxlength="40" value={form?.displayName ?? ''} />
		</label>
		<label class="field">Password <span class="hint">At least {PASSWORD_MIN} characters. A few random words works well.</span>
			<input name="password" type="password" autocomplete="new-password" required minlength={PASSWORD_MIN} />
		</label>
		<button class="primary">Create account</button>
	</form>
	<p class="muted">Already have an account? <a href="/signin">Sign in</a></p>
</main>
