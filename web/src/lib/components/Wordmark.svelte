<script lang="ts">
	import { base } from '#lib/base.ts';

	let { height = 40 }: { height?: number } = $props();
</script>

<span class="wordmark" style:height="{height}px">
	<img class="pub" src="{base}/brand/wordmark.svg" alt="Dartboard" {height} />
	<img class="day" src="{base}/brand/wordmark-day.svg" alt="" aria-hidden="true" {height} />
</span>

<style>
	.wordmark {
		display: inline-block;
		line-height: 0;
	}

	img {
		height: 100%;
		width: auto;
	}

	.day {
		display: none;
	}

	:global([data-theme='day']) .pub {
		display: none;
	}

	:global([data-theme='day']) .day {
		display: inline;
	}
</style>
