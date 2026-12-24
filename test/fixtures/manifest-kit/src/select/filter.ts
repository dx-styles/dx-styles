import { extendParts } from "dx-styles";

import { select } from "./parts";

export const filterSelect = extendParts(
  select,
  { trigger: { states: ["filtering"] }, clear: { states: ["disabled"] } },
  { states: { filtering: true } },
);
