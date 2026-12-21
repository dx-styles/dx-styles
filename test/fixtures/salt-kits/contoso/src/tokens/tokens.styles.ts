import { createTheme, createTokenContract, createVar, css, setVar } from "dx-styles";

// The same readable prefix in both kits: readable names are the author's, outside any salt.
export const tokens = createTokenContract(
  { color: { surface: null, text: null, accent: null } },
  { prefix: "kit" },
);

export const theme = createTheme(tokens, {
  color: { surface: "rgb(255, 228, 225)", text: "rgb(72, 61, 139)", accent: "rgb(255, 140, 0)" },
});

export const gapVar = createVar();

export const stack = css(setVar(gapVar, "22px"), {
  display: "flex",
  flexDirection: "column",
  rowGap: gapVar,
  backgroundColor: tokens.color.surface,
});
