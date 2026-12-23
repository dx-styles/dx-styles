import { recipe } from "dx-styles";
import { createElement, type ReactElement } from "react";

import { buttonVars } from "./tokens.js";

export const button = recipe({
  base: { display: "inline-flex", borderRadius: 4 },
  variants: {
    tone: {
      brand: { color: "white", backgroundColor: buttonVars.bg },
      muted: { color: "gray" },
    },
  },
  defaultVariants: { tone: "brand" },
});

export interface ButtonProps {
  readonly label: string;
  readonly tone?: "brand" | "muted";
}

export function Button({ label, tone }: ButtonProps): ReactElement {
  return createElement("button", { className: button({ tone }), type: "button" }, label);
}
