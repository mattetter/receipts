<!-- Shown for errors like "page not found". -->
<script lang="ts">
	import { page } from '$app/state';
</script>

<svelte:head><title>{page.status} · Receipts</title></svelte:head>

<main class="form-page">
	<h1>{page.status === 404 ? 'Not found' : 'Something went wrong'}</h1>
	<p>{page.error?.message}</p>
	<p><a href="/">Back to all questions</a></p>
</main>
