<script lang="ts">
	// A number that counts to its new value in about 350 ms: one requestAnimationFrame loop that
	// only touches this text. A change while it runs finishes the old count at once, so input is
	// never held back.
	let { value, from, ms = 350 }: { value: number; from?: number; ms?: number } = $props();

	// svelte-ignore state_referenced_locally
	let shown = $state(from ?? value);
	// svelte-ignore state_referenced_locally
	let settled = value;
	let first = true;
	let frame = 0;

	function still(): boolean {
		return (
			typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches
		);
	}

	$effect(() => {
		const target = value;
		const start = first ? (from ?? target) : settled;
		first = false;
		settled = target;
		cancelAnimationFrame(frame);
		if (start === target || still()) {
			shown = target;
			return;
		}
		shown = start;
		const t0 = performance.now();
		const step = (now: number) => {
			// A frame's time can lie just before t0, which must not count in the wrong direction.
			const p = Math.max(0, Math.min(1, (now - t0) / ms));
			const eased = 1 - (1 - p) * (1 - p) * (1 - p);
			shown = Math.round(start + (target - start) * eased);
			if (p < 1) frame = requestAnimationFrame(step);
		};
		frame = requestAnimationFrame(step);
		return () => cancelAnimationFrame(frame);
	});
</script>

<span class="count">{shown}</span>

<style>
	.count {
		font-variant-numeric: tabular-nums;
	}
</style>
