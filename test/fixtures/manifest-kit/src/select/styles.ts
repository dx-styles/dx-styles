import { css } from "dx-styles";

import { internals, tokens } from "../tokens";
import { select, selectVars } from "./parts";

export const trigger = css({
  color: tokens.color.fg,
  outlineWidth: internals.ring,
  [select.trigger.is.open]: { outlineColor: tokens.color.ring },
});

export const popup = css({ maxHeight: selectVars.maxHeight });
