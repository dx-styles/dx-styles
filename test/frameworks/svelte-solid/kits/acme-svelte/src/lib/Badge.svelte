<!-- Sets custom properties of the package of styles, whose names are hashed. -->
<script lang="ts">
  import { badge, badgeStrong, compactBadge, tint } from "@acme/styles";
  import { setVar } from "dx-styles";
  import type { HTMLAttributes } from "svelte/elements";

  let {
    color,
    compact = false,
    strong = false,
    class: className,
    children,
    ...rest
  }: HTMLAttributes<HTMLSpanElement> & {
    color?: string;
    compact?: boolean;
    strong?: boolean;
  } = $props();

  const vars = $derived({
    ...(color === undefined ? null : setVar(tint, color)),
    ...(compact ? compactBadge : null),
  });
  // Svelte takes a string for `style`, not an object.
  const style = $derived(
    Object.entries(vars)
      .map(([name, value]) => `${name}: ${value};`)
      .join(" "),
  );
</script>

<span
  class={[badge, strong && badgeStrong, className]}
  style={style || undefined}
  {...rest}>{@render children?.()}</span
>
