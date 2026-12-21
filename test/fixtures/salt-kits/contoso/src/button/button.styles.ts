import { recipe } from "dx-styles";

import { tokens } from "../tokens/tokens.styles";

export const button = recipe({
  base: {
    display: "inline-flex",
    borderStyle: "solid",
    borderTopWidth: "1px",
    backgroundColor: tokens.color.accent,
  },
  variants: {
    tone: { primary: { color: "rgb(255, 0, 255)" }, neutral: { color: "rgb(0, 128, 128)" } },
    size: { sm: { paddingTop: "7px" }, lg: { paddingTop: "19px" } },
  },
  compoundVariants: [{ tone: "primary", size: "lg", css: { borderTopWidth: "9px" } }],
  defaultVariants: { tone: "primary", size: "sm" },
});
