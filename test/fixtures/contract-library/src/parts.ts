import { type Block, defineParts, type PartSpecs, type StateVocabulary } from "dx-styles";

export const states = {
  focused: { selector: ":focus-visible" },
  open: { attribute: "data-state", value: "open" },
  side: ["top", "bottom"],
  vertical: true,
} as const satisfies StateVocabulary;

export const toolbar = defineParts(
  "acme-toolbar",
  {
    item: {
      className: "acme-item",
      localStates: { size: ["small", "large"] },
      states: ["focused"],
    },
    root: { states: ["vertical", "side"] },
  },
  { states },
);

const chipSpecs = { root: { states: ["open"] } } as const satisfies PartSpecs;
export const chip: Block<"acme-chip", typeof states, typeof chipSpecs> = defineParts(
  "acme-chip",
  chipSpecs,
  { states },
);

/** The parts of the toolbar under a second name. */
export const toolbarParts = { ...toolbar };
export const separator = defineParts("acme-separator", { root: {} });
