<script lang="ts" module>
	export type IconName = 'home' | 'players' | 'leagues' | 'stats';
</script>

<script lang="ts">
	let { name }: { name: IconName } = $props();
</script>

<svg
	viewBox="0 0 24 24"
	width="28"
	height="28"
	fill="none"
	stroke="currentColor"
	stroke-width="2"
	stroke-linecap="round"
	stroke-linejoin="round"
	aria-hidden="true"
	focusable="false"
>
	{#if name === 'home'}
		<!-- A board seen from the oche: rings and the bull. -->
		<circle cx="12" cy="12" r="9" />
		<circle cx="12" cy="12" r="4.5" />
		<circle cx="12" cy="12" r="0.8" />
	{:else if name === 'players'}
		<circle cx="12" cy="8" r="3.5" />
		<path d="M4.5 20c0-4 3.4-6.5 7.5-6.5s7.5 2.5 7.5 6.5" />
	{:else if name === 'leagues'}
		<!-- A podium. -->
		<path d="M3 20h18" />
		<path d="M4.5 20v-6h4.5v6" />
		<path d="M9 20V5h6v15" />
		<path d="M15 20v-9h4.5v9" />
	{:else}
		<path d="M3.5 3.5v17h17" />
		<path d="M7.5 15l3.5-4.5 3 2.5 5-6.5" />
	{/if}
</svg>
