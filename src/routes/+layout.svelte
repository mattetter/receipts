<script lang="ts">
	import favicon from '#lib/assets/favicon.svg';
	import '../app.css';
	import type { LayoutProps } from './$types';

	let { children, data }: LayoutProps = $props();
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
</svelte:head>

<header>
	<div class="bar">
		<a href="/" class="logo">Receipts</a>
		<nav>
			{#if data.user}
				<a href="/account">{data.user.displayName}</a>
				<form method="POST" action="/signout"><button class="link">Sign out</button></form>
			{:else}
				<a href="/signin">Sign in</a>
			{/if}
		</nav>
	</div>
</header>

{#if data.user && !data.user.verified}
	<div class="confirm-bar">Check your email to confirm your address before adding evidence. <a href="/account">Resend the link</a></div>
{/if}

{@render children()}

<style>
	header {
		background: var(--card);
		border-bottom: 1px solid var(--line);
	}
	.bar {
		max-width: 1160px;
		margin: 0 auto;
		padding: 14px 24px;
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 16px;
	}
	.logo {
		font-weight: 700;
		font-size: 20px;
		color: var(--ink);
		text-decoration: none;
	}
	nav {
		display: flex;
		align-items: center;
		gap: 16px;
		font-size: 15px;
		font-weight: 500;
	}
	nav form {
		margin: 0;
	}
	.link {
		font: inherit;
		background: none;
		border: none;
		padding: 0;
		color: var(--blue);
		cursor: pointer;
	}
	.confirm-bar {
		background: var(--blue-soft);
		color: var(--blue-dark);
		text-align: center;
		font-size: 14px;
		padding: 8px 24px;
	}
</style>
