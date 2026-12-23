<!-- Sets a custom property of the package of styles, whose name is hashed. -->
<script lang="ts">
  import { badge, badgeStrong, tint } from "@acme/styles";
  import { varName } from "dx-styles";
  import type { HTMLAttributes } from "svelte/elements";

  let {
    color,
    strong = false,
    class: className,
    children,
    ...rest
  }: HTMLAttributes<HTMLSpanElement> & {
    color?: string;
    strong?: boolean;
  } = $props();
</script>

<span
  class={[badge, strong && badgeStrong, className]}
  style={color === undefined ? undefined : `${varName(tint)}: ${color}`}
  {...rest}>{@render children?.()}</span
>
