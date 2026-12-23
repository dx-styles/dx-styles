<script>
  import "../global.css";
  import "../kit.js";
  import { onMount } from "svelte";

  const { children } = $props();

  onMount(() => {
    document.body.dataset.hydrated = "yes";
  });
</script>

<a id="to-eager" href="/eager">eager</a>
<a id="to-lazy" href="/lazy">lazy</a>
{@render children()}
