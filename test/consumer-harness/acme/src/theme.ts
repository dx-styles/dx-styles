import { assignVars, createGlobalTheme, createTheme } from "dx-styles";

import { tokens } from "./tokens.js";

// The defaults of the palette and its dark theme, by a class and by an attribute. No component
// reads this module when it runs, so the package lists it in `sideEffects`.
export const defaults: typeof tokens = createGlobalTheme(":root", tokens, {
  color: { brand: "navy", surface: "white" },
});

export const dark = createTheme(
  defaults,
  { color: { surface: "black" } },
  { extra: { colorScheme: "dark" }, name: "acme-dark", partial: true },
);

createGlobalTheme(
  '[data-acme-theme="dark"]',
  defaults,
  { color: { surface: "black" } },
  {
    extra: {
      colorScheme: "dark",
      "@media (prefers-contrast: more)": assignVars(defaults, { color: { brand: "white" } }),
    },
  },
);
