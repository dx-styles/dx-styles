<!-- A component with styles of its own, in a style module next to it. -->
<script lang="ts">
  import { varName } from "dx-styles";
  import type { HTMLAttributes } from "svelte/elements";

  import { card, cardGap, cardTitle } from "./card.styles.js";

  let {
    gap,
    title,
    class: className,
    children,
    ...rest
  }: HTMLAttributes<HTMLElement> & { gap?: string; title: string } = $props();
</script>

<section
  class={[card, className]}
  style={gap === undefined ? undefined : `${varName(cardGap)}: ${gap}`}
  {...rest}
>
  <h2 class={cardTitle}>{title}</h2>
  {@render children?.()}
</section>
