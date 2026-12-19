<script lang="ts">
	import { page } from '$app/state';
	import Watch from '#lib/components/watch/Watch.svelte';
</script>

<!-- Needs no account: whoever has the link may watch. -->
{#key page.params.token}
	<Watch token={page.params.token ?? ''} />
{/key}
