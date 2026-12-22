import { css, keyframes } from "dx-styles";

import { tokens } from "../tokens/tokens.styles";

export const fadeIn = keyframes({
  from: { opacity: 0.25 },
  to: { opacity: 0.75 },
});

export const card = css({
  display: "grid",
  paddingTop: "16px",
  borderRadius: "12px",
  backgroundColor: "rgb(255, 250, 205)",
  color: tokens.color.text,
  animation: `${fadeIn} 2s linear -1s paused both`,
  "& + &": { marginTop: "6px" },
});

export const cardTitle = css({ fontWeight: 700, fontSize: "18px" });

export const pulse = css({
  outlineStyle: "solid",
  outlineWidth: "1px",
  animation: "pulse 2s linear -1s paused both",
  "@keyframes pulse": { from: { outlineOffset: "0px" }, to: { outlineOffset: "8px" } },
});

// A free nested layer name inside a style (the 1.x layer option nests it under the build's layer).
export const resetBox = css({ paddingTop: "1px", "@layer reset": { marginTop: "0px" } });
