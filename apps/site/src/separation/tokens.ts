import { createGlobalTheme } from "dx-styles";

import { tokens } from "../theme/contract";
import { selectVars } from "./parts";

// The attribute is the switch of this layer in the picture. A library writes its
// defaults on `:root`.
createGlobalTheme("[data-plate-tokens]", selectVars, {
  accent: tokens.color.text,
  onAccent: tokens.color.paper,
  surface: tokens.color.paper,
  line: tokens.color.rule,
  radius: "16px",
  space: "12px",
});
