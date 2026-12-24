// The parts and the states of `defineParts()` in one copy of dx-styles. A line
// that ends in `// error` must fail to compile, with the text after it in the
// message, and every other line must compile.
import {
  type AnyPart,
  type Block,
  createTokenContract,
  css,
  defineParts,
  type Part,
  type PartSpecs,
  type StateEntry,
  type StateSelectors,
  type StateVocabulary,
} from "dx-styles";

const states = {
  disabled: { attribute: "disabled" },
  "focus-ring": true,
  open: { attribute: "data-state", value: "open" },
  side: ["top", "bottom"],
  sort: { attribute: "aria-sort", values: ["ascending", "none"] },
} as const satisfies StateVocabulary;
export const select = defineParts(
  "acme-select",
  {
    item: { className: "Item", states: ["sort", "focus-ring"] },
    label: {},
    popup: { states: ["side", "open"] },
    root: { states: ["disabled"] },
  },
  { states },
);

// States of one part, which may have the name of a state that the part does not list.
export const combo = defineParts(
  "acme-combo",
  {
    option: {
      localStates: { disabled: ["soft", "hard"], focused: { selector: ":focus-visible" } },
      states: ["open"],
    },
    root: { localStates: { disabled: { selector: ".acme-combo-off" } } },
  },
  { states },
);

export const strings: readonly string[] = [
  combo.option.is.disabled.soft,
  combo.option.not.disabled.any,
  combo.option.is.open,
  combo.option.when.focused,
  combo.root.is.disabled,
  select.root.className,
  select.root.is.disabled,
  select.popup.is.open,
  select.popup.is.side.any,
  select.popup.not.side.bottom,
  select.popup.when.side.top,
  select.item.not["focus-ring"],
  select.item.is.sort.ascending,
];
css({ [select.popup.is.side.top]: { color: "red" }, [`${select.root.when.disabled} &`]: { opacity: 0 } });
select.root.is.open; // error: Property 'open' does not exist
select.label.is.open; // error: Property 'open' does not exist
select.popup.is.side.left; // error: Property 'left' does not exist
select.popup.is.side.toUpperCase(); // error
select.popup.is.open.any; // error
select.rooot; // error
combo.root.is.focused; // error: Property 'focused' does not exist
combo.option.is.disabled.off; // error: Property 'off' does not exist
combo.option.is.focused.any; // error

// The declaration keeps its types, for calls that build on it.
export const declared: readonly ["acme-select", "open", "Item"] = [
  select.$block.name,
  select.$block.states.open.value,
  select.$block.parts.item.className,
];
export const version: 1 = select.$block.version;
export const comboState: ".acme-combo-off" = combo.$block.parts.root.localStates.disabled.selector;

// A handle passes where an API takes the handle of any part.
export const parts: readonly AnyPart[] = [select.root, select.popup, select.label];
createTokenContract({ gap: null }, { declaredOn: [select.root], prefix: "acme" });

// Named and annotated.
const specs = { root: { states: ["open"] } } as const satisfies PartSpecs;
export const annotated: Block<"acme-chip", typeof states, typeof specs> = defineParts(
  "acme-chip",
  specs,
  { states },
);
export const chipRoot: Part<typeof states, "open"> = annotated.root;
export const chipStates: StateSelectors<typeof states, "open" | "side"> = {
  ...annotated.root.is,
  ...select.popup.is,
};

// Without a vocabulary, and with one that is written in the call.
export const box = defineParts("acme-box", { root: {} });
export const tag = defineParts("acme-tag", { root: { states: ["on"] } }, { states: { on: true } });
tag.root.is.on.trim();
box.root.is.on; // error
defineParts("acme-box", { root: { states: ["on"] } }); // error
defineParts("acme-box", { root: { states: ["disbled"] } }, { states }); // error: Type '"disbled"' is not assignable
defineParts("acme-box", { root: { class: "x" } }); // error
defineParts("acme-box", { root: "x" }); // error
defineParts("acme-box", { root: { localStates: { on: 1 } } }); // error
defineParts("acme-box", { root: { localStates: { on: { slector: ":hover" } } } }); // error
defineParts("acme-box"); // error
defineParts(1, { root: {} }); // error

// Options and entries. A key of a part or an entry that dx-styles does not know is
// a type error where it stands alone; beside a known one the build finds it.
defineParts("acme-box", { root: {} }, { state: states }); // error: 'state' does not exist
defineParts("acme-box", { root: {} }, { states, stability: "stable" }); // error: 'stability' does not exist
defineParts("acme-box", { root: {} }, { states: { on: 1 } }); // error
defineParts("acme-box", { root: {} }, { states: { on: false } }); // error
defineParts("acme-box", { root: {} }, { states: { on: { atribute: "x" } } }); // error
const loose = { on: true };
defineParts("acme-box", { root: { states: ["on"] } }, { states: loose }); // error
export const misspelled = { on: { atribute: "x" } } satisfies StateVocabulary; // error
export const entries: readonly StateEntry[] = [
  true,
  ["a"],
  { attribute: "disabled" },
  { value: "a" },
  { attribute: "data-state", value: "a" },
  { values: ["a"] },
  { selector: ":hover" },
  // The types take these four, and the build refuses them.
  { attribute: "data-state", selector: ":hover" },
  {},
  [],
  { value: "a", values: ["b"] },
];
