import { createGlobalTheme } from "dx-styles";

import { tokens } from "./contract";

// The switch in the header writes the attribute; without it the system decides.
createGlobalTheme(
  ':root[data-theme="light"]',
  tokens,
  {},
  { sublayer: "themes", extra: { colorScheme: "light" } },
);

createGlobalTheme(
  ':root[data-theme="dark"]',
  tokens,
  {},
  { sublayer: "themes", extra: { colorScheme: "dark" } },
);
