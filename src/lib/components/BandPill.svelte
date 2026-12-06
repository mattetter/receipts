<!-- The band label: Strong, Moderate, Weak, or No evidence. -->
<script lang="ts">
	import type { Band } from '#lib/scoring/score.ts';

	let { band, prefix = '' }: { band: Band; prefix?: string } = $props();
	const LABEL: Record<Band, string> = { strong: 'Strong', moderate: 'Moderate', weak: 'Weak', none: 'No evidence yet' };
</script>

<span class="pill {band}">{prefix}{LABEL[band]}</span>

<style>
	.pill {
		display: inline-block;
		font-size: 12px;
		font-weight: 600;
		padding: 3px 9px;
		border-radius: 999px;
		border: 1px solid transparent;
		white-space: nowrap;
	}
	.strong {
		background: var(--blue);
		color: #fff;
	}
	.moderate {
		background: var(--blue-soft);
		color: var(--blue-dark);
	}
	.weak {
		background: #fff;
		border-color: #8a8a85;
		color: var(--ink-2);
	}
	.none {
		background: #f0f0ec;
		color: var(--muted);
	}
</style>
