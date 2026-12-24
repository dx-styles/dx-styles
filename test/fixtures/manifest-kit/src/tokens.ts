import { assignVars, createGlobalTheme, createTheme, createTokenContract } from "dx-styles";

export const tokens = createTokenContract(
  {
    color: {
      fg: { $default: "#222", $description: "Text on a surface." },
      ring: null,
    },
    space: { $default: "8px", $deprecated: "Use gap.", $category: "Spacing" },
  },
  { category: "Color", declaredOn: ["themes"], prefix: "acme" },
);

export const internals = createTokenContract(
  { ring: { $default: "2px" } },
  { naming: "hash", prefix: "acme-internal" },
);

createGlobalTheme(
  ":root",
  tokens,
  { color: { fg: "#222" } },
  {
    extra: {
      colorScheme: "light",
      "@media (prefers-contrast: more)": assignVars(tokens, { color: { fg: "#000" } }),
    },
  },
);

export const dark = createTheme(
  tokens,
  { color: { fg: "#eee", ring: "#fff" } },
  { name: "acme-dark", extra: { colorScheme: "dark" } },
);

export const compact = createTheme(tokens, { space: "4px" }, { partial: true });
