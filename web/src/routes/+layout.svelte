<script lang="ts">
	import '#lib/polyfills.ts';
	import '#lib/styles/fonts.css';
	import '#lib/styles/tokens.css';
	import '#lib/styles/base.css';

	let { children } = $props();
</script>

{@render children()}
