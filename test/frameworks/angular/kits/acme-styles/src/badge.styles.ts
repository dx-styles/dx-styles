import { createVar, css, setVar } from "dx-styles";

import { badgeInternals } from "./badge-vars.styles";
import { tokens } from "./tokens.styles";

/**
 * The colour of one badge, a custom property with a hashed name. The name repeats the binding's
 * under `displayName`, so the binding has no capital letter: Angular's server renderer writes the
 * custom properties it sets in lower case.
 */
export const tint = createVar();

export const badge = css(setVar(tint, tokens.color.brand), {
  border: "2px solid",
  borderColor: tint,
  borderRadius: badgeInternals.radius,
  color: tint,
  padding: badgeInternals.padding,
});

export const badgeStrong = css({
  backgroundColor: tint,
  color: "rgb(255, 255, 255)",
});
