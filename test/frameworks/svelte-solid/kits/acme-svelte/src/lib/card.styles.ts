import { tokens } from "@acme/styles";
import { createVar, css, setVar } from "dx-styles";

/** The card's `gap` prop. The variable is in this module, not in one of its own: see stack-gap.styles.ts. */
export const cardGap = createVar();

export const card = css(setVar(cardGap, "8px"), {
  display: "grid",
  gap: cardGap,
  padding: "16px",
  outline: "3px solid",
  outlineColor: tokens.color.brand,
});

export const cardTitle = css({ fontWeight: 600, textAlign: "center" });
