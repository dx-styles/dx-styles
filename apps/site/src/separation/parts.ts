import { createTokenContract, defineParts } from "dx-styles";

export const select = defineParts(
  "site-select",
  {
    root: {},
    trigger: { states: ["open"] },
    popup: { states: ["open"] },
    option: { states: ["selected"] },
    swatch: {},
  },
  {
    states: {
      open: { attribute: "data-state", value: "open" },
      selected: { attribute: "aria-selected", value: "true" },
    },
  },
);

export const selectVars = createTokenContract(
  { accent: null, onAccent: null, surface: null, line: null, radius: null, space: null },
  { prefix: "site-select" },
);
