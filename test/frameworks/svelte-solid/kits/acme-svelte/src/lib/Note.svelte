<!--
  A mistake, kept to show its result: WyW does not read `.svelte` files, so this css() is published as
  it is written and gives a class that no stylesheet has.
-->
<script module lang="ts">
  import { css } from "dx-styles";

  const note = css({ padding: "5px 12px" });
</script>

<script lang="ts">
  import type { HTMLAttributes } from "svelte/elements";

  let { children, ...rest }: HTMLAttributes<HTMLParagraphElement> = $props();
</script>

<p class={note} {...rest}>{@render children?.()}</p>
