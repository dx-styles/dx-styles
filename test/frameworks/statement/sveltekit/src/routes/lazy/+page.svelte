<script>
  import { onMount } from "svelte";

  let Probe = $state();

  onMount(async () => {
    Probe = (await import("../../Probe.svelte")).default;
  });
</script>

<Probe />
