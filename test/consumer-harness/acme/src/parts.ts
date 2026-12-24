import { createTokenContract, defineParts, type StateVocabulary } from "dx-styles";

/** The states of every component, which other kits may build on. */
export const acmeStates = {
  disabled: { attribute: "disabled" },
  focused: { selector: ":is(:focus-visible, .acme-focused *)" },
  open: { attribute: "data-state", value: "open" },
  side: ["top", "bottom"],
} as const satisfies StateVocabulary;

export const select = defineParts(
  "acme-select",
  {
    root: { states: ["disabled"] },
    popup: { states: ["open", "side", "focused"] },
    itemIndicator: {},
  },
  { states: acmeStates },
);

/** The property that the popup reads, which the library's own rules set on that element. */
export const selectVars = createTokenContract(
  { maxHeight: { $default: "300px" } },
  { case: "kebab", declaredOn: [select.popup], prefix: "acme-select" },
);

// A library may pass on a class that it does not have.
const productClassName: string | undefined = undefined;

export const menu = defineParts(
  "acme-menu",
  {
    root: {
      className: productClassName,
      localStates: { current: { selector: ".acme-menu-current" } },
      states: ["open"],
    },
  },
  { states: acmeStates },
);
