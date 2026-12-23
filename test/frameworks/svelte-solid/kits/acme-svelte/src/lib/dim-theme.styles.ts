import { tokens } from "@acme/styles";
import { assignVars, createTheme } from "dx-styles";

import { cardVars } from "./card-vars.styles.js";

/** A theme for an element around this library's components: a token of @acme/styles, and the corners of the cards. */
export const dimTheme = createTheme(
  tokens,
  { color: { brand: "rgb(94, 234, 212)" } },
  {
    name: "acme-svelte-dim",
    partial: true,
    extra: { ...assignVars(cardVars, { radius: "2px" }), colorScheme: "dark" },
  },
);
