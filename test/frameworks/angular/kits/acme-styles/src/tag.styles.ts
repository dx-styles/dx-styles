import { css } from "dx-styles";

import { tokens } from "./tokens.styles";

/** Not in the package's entry: its CSS goes with the Angular component that uses it. */
export const tag = css({
  outline: "3px solid",
  outlineColor: tokens.color.brand,
  padding: "3px 10px",
});
