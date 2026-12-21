import { createTheme, createTokenContract, createVar, css, setVar } from "dx-styles";

// The same readable prefix in both kits: readable names are the author's, outside any salt.
export const tokens = createTokenContract(
  { color: { surface: null, text: null, accent: null } },
  { prefix: "kit" },
);

export const theme = createTheme(tokens, {
  color: { surface: "rgb(240, 248, 255)", text: "rgb(25, 25, 112)", accent: "rgb(0, 128, 0)" },
});

export const gapVar = createVar();

export const stack = css(setVar(gapVar, "10px"), {
  display: "flex",
  flexDirection: "column",
  rowGap: gapVar,
  backgroundColor: tokens.color.surface,
});
