<!-- A component over the package of styles, which @acme/angular and @acme/solid use too. -->
<script lang="ts">
  import { button } from "@acme/styles";
  import type { HTMLButtonAttributes } from "svelte/elements";

  let {
    size = "md",
    tone = "primary",
    class: className,
    children,
    ...rest
  }: HTMLButtonAttributes & {
    size?: "sm" | "md";
    tone?: "primary" | "neutral";
  } = $props();
</script>

<button class={[button({ size, tone }), className]} {...rest}
  >{@render children?.()}</button
>
