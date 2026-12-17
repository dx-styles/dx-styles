import { recipe } from "dx-styles";
import { createElement, type ReactElement } from "react";

import { tokens } from "./tokens.js";

export const button = recipe({
  base: { display: "inline-flex", borderRadius: 4 },
  variants: {
    tone: {
      accent: { color: "white", backgroundColor: tokens.color.accent },
      muted: { color: "gray" },
    },
  },
  defaultVariants: { tone: "accent" },
});

export interface ButtonProps {
  readonly label: string;
  readonly tone?: "accent" | "muted";
}

export function Button({ label, tone }: ButtonProps): ReactElement {
  return createElement("button", { className: button({ tone }), type: "button" }, label);
}
