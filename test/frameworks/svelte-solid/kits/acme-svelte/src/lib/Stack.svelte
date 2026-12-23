<script lang="ts">
  import { varName } from "dx-styles";
  import type { HTMLAttributes } from "svelte/elements";

  import { stackGap } from "./stack-gap.styles.js";
  import { stack } from "./stack.styles.js";

  let {
    gap,
    children,
    ...rest
  }: HTMLAttributes<HTMLDivElement> & { gap: string } = $props();
</script>

<div class={stack} style={`${varName(stackGap)}: ${gap}`} {...rest}>
  {@render children?.()}
</div>
