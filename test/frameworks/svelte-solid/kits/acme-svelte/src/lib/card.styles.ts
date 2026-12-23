import { tokens } from "@acme/styles";
import { createVar, css, setVar } from "dx-styles";

import { cardInternals, cardVars } from "./card-vars.styles.js";

/** The card's `gap` prop. The variable is in this module, not in one of its own: see stack-gap.styles.ts. */
export const cardGap = createVar();

export const card = css(setVar(cardGap, "8px"), {
  display: "grid",
  gap: cardGap,
  borderRadius: cardVars.radius,
  padding: "16px",
  outline: "3px solid",
  outlineColor: tokens.color.brand,
});

export const cardTitle = css({
  borderRadius: cardInternals.title.radius,
  fontWeight: 600,
  padding: cardInternals.title.padding,
  textAlign: "center",
});
