import { defineParts, type StateVocabulary } from "dx-styles";

/** The states of every component, which other kits may build on. */
export const acmeStates = {
  disabled: { attribute: "disabled" },
  open: { attribute: "data-state", value: "open" },
  side: ["top", "bottom"],
} as const satisfies StateVocabulary;

export const select = defineParts(
  "acme-select",
  {
    root: { states: ["disabled"] },
    popup: { states: ["open", "side"] },
    itemIndicator: {},
  },
  { states: acmeStates },
);

// A library may pass on a class that it does not have.
const productClassName: string | undefined = undefined;

export const menu = defineParts(
  "acme-menu",
  { root: { className: productClassName, states: ["open"] } },
  { states: acmeStates },
);
