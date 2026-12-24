import { extendParts, type Extension, type PartSpecs, type StateVocabulary } from "dx-styles";

import { toolbar } from "./parts.js";

/** What an optional module of the library adds to the toolbar. */
export const overflowToolbar = extendParts(
  toolbar,
  {
    item: { localStates: { priority: ["low", "high"] }, states: ["open", "overflowing"] },
    overflowMenu: { states: ["side"] },
  },
  { states: { overflowing: true } },
);

const states = { dragging: { value: "true" } } as const satisfies StateVocabulary;
const specs = {
  dragHandle: { className: "acme-drag-handle" },
  item: { states: ["dragging"] },
} as const satisfies PartSpecs;
export const dragToolbar: Extension<typeof toolbar, typeof specs, typeof states> = extendParts(
  toolbar,
  specs,
  { states },
);

/** The toolbar with the parts of its optional module. */
export const fullToolbar = { ...toolbar, ...overflowToolbar };
