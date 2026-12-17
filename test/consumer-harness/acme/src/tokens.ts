import { createTheme, createTokenContract, css, keyframes } from "dx-styles";

export const tokens = createTokenContract(
  { color: { accent: null, surface: null } },
  { prefix: "acme" },
);

export const theme = createTheme(tokens, {
  color: { accent: "rebeccapurple", surface: "white" },
});

export const fadeIn = keyframes({
  from: { opacity: 0 },
  to: { opacity: 1 },
});

export const surface = css({
  backgroundColor: tokens.color.surface,
  animationName: fadeIn,
});
