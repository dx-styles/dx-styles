import { badge, badgeStrong, tint } from "@acme/styles";
import type { ComponentProps } from "@solidjs/web";
import { setVar } from "dx-styles";
import { omit } from "solid-js";

export interface BadgeProps extends ComponentProps<"span"> {
  color?: string;
  strong?: boolean;
}

/** Sets a custom property of the package of styles, whose name is hashed. */
export function Badge(props: BadgeProps) {
  const rest = omit(props, "class", "color", "strong");
  return (
    <span
      class={[badge, props.strong && badgeStrong, props.class]}
      style={props.color === undefined ? undefined : setVar(tint, props.color)}
      {...rest}
    />
  );
}
