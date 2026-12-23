import { assignVars, setVar } from "dx-styles";
import type { StyleValue } from "vue";

import { toolbarVars } from "./tokens";

/** The style of the toolbar's root element: `VarAssignments` is a Vue style. */
export function rootStyle(gap: number | undefined): StyleValue {
  return [assignVars(toolbarVars, { ring: { color: "navy" } }), gap === undefined ? undefined : setVar(toolbarVars.gap, `${gap}px`)];
}
