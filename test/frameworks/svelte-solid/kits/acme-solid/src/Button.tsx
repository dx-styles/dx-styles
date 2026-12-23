import { button } from "@acme/styles";
import type { ComponentProps } from "@solidjs/web";
import { omit } from "solid-js";

export interface ButtonProps extends ComponentProps<"button"> {
  size?: "sm" | "md";
  tone?: "primary" | "neutral";
}

/** A component over the package of styles, which @acme/angular and @acme/svelte use too. */
export function Button(props: ButtonProps) {
  const rest = omit(props, "class", "size", "tone");
  return (
    <button
      class={[button({ size: props.size, tone: props.tone }), props.class]}
      {...rest}
    />
  );
}
