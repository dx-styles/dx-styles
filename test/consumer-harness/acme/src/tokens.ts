import {
  createTheme,
  createTokenContract,
  css,
  emptyValue,
  fallbackVar,
  keyframes,
} from "dx-styles";

export const tokens = createTokenContract(
  {
    color: {
      /** The color of the brand. */
      brand: null,
      surface: null,
      text: { $name: "text", $default: "black" },
    },
    gap: { $default: "4px", $category: "Spacing", $description: "Space between the items." },
  },
  { category: "Palette", declaredOn: ["themes"], prefix: "acme" },
);

/** The properties of a button, which take their defaults from the palette. */
export const buttonVars = createTokenContract(
  {
    bg: { $default: tokens.color.brand, $stability: "experimental" },
    bgHover: {
      $default: fallbackVar(tokens.color.brand, "gray"),
      $deprecated: "Set bg in a rule with :hover.",
    },
  },
  { case: "kebab", category: "Button", declaredOn: [], prefix: "acme-button" },
);

/** Private to the library, but an application may read them. */
export const internals = createTokenContract(
  { ring: { width: { $default: "2px" } }, shadow: { $default: emptyValue } },
  { naming: "hash", prefix: "acme-internal" },
);

export const theme = createTheme(tokens, {
  color: { brand: "rebeccapurple", surface: "white" },
});

export const fadeIn = keyframes({
  from: { opacity: 0 },
  to: { opacity: 1 },
});

export const surface = css({
  backgroundColor: tokens.color.surface,
  animationName: fadeIn,
  boxShadow: `${internals.shadow} 0 0 1px black`,
  outlineWidth: internals.ring.width,
});
