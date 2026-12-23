import { badge, badgeStrong, compactBadge, tint } from "@acme/styles";
import type { ComponentProps } from "@solidjs/web";
import { setVar } from "dx-styles";
import { omit } from "solid-js";

export interface BadgeProps extends ComponentProps<"span"> {
  color?: string;
  compact?: boolean;
  strong?: boolean;
}

/** Sets custom properties of the package of styles, whose names are hashed. */
export function Badge(props: BadgeProps) {
  const rest = omit(props, "class", "color", "compact", "strong");
  return (
    <span
      class={[badge, props.strong && badgeStrong, props.class]}
      style={{
        ...(props.color === undefined ? null : setVar(tint, props.color)),
        ...(props.compact ? compactBadge : null),
      }}
      {...rest}
    />
  );
}
