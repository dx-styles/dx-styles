import { createVar } from "dx-styles";

/**
 * A mistake, kept to show its result: WyW's CLI does not rewrite a module that emits no CSS, so this
 * call is published, and at run time it gives another name than the one in the stylesheet.
 */
export const stackGap = createVar();
