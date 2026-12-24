import { css } from "dx-styles";

import { tokens } from "../theme/contract";

/** Shapes inside print over each other, and never over what is behind them. */
export const press = css({ isolation: "isolate" });

export const ink = {
  yellow: css({ fill: tokens.color.yellow, mixBlendMode: "multiply" }),
  pink: css({ fill: tokens.color.pink, mixBlendMode: "multiply" }),
  blue: css({ fill: tokens.color.blue, mixBlendMode: "multiply" }),
};
