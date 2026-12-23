import type { ComponentProps } from "@solidjs/web";
import { setVar } from "dx-styles";
import { omit } from "solid-js";

import { card, cardGap, cardTitle } from "./card.styles";

export interface CardProps extends ComponentProps<"section"> {
  gap?: string;
  title: string;
}

/** A component with styles of its own, in a style module next to it. */
export function Card(props: CardProps) {
  const rest = omit(props, "children", "class", "gap", "title");
  return (
    <section
      class={[card, props.class]}
      style={props.gap === undefined ? undefined : setVar(cardGap, props.gap)}
      {...rest}
    >
      <h2 class={cardTitle}>{props.title}</h2>
      {props.children}
    </section>
  );
}
