import { select } from "acme";
import { extendParts } from "dx-styles";

/** What this kit adds to the select of `acme`. */
export const northwindSelect = extendParts(
  select,
  {
    popup: { states: ["disabled", "northwindLoading"] },
    northwindBadge: { className: "northwind-select__badge", states: ["open"] },
  },
  { states: { northwindLoading: { selector: '[aria-busy="true"]' } } },
);
