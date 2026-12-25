// The parts and the states of `defineParts()` and `extendParts()` in one copy of
// dx-styles. A line that ends in `// error` must fail to compile, with the text
// after it in the message, and every other line must compile.
import {
  type AnyPart,
  type Block,
  createTokenContract,
  css,
  defineParts,
  extendParts,
  type Extension,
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
export type Opened = Part<typeof states, "opened">; // error: Type '"opened"' does not satisfy the constraint
export type Sides = StateSelectors<typeof states, "sides">; // error: Type '"sides"' does not satisfy the constraint
export function whenState<TVocab, TName extends keyof TVocab>(part: Part<TVocab, TName>, name: TName) {
  return part.when[name];
}
whenState(select.popup, "open");
whenState(select.label, "open"); // error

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

// An extension has a handle for each part that it lists: a part of the block with the states of both,
// and a part of its own.
export const northwindSelect = extendParts(
  select,
  {
    northwindBadge: { className: "northwind-select__badge", states: ["side", "northwindLoading"] },
    popup: {
      localStates: { northwindTone: ["calm", "loud"] },
      states: ["disabled", "northwindLoading"],
    },
  },
  { states: { northwindLoading: { selector: '[aria-busy="true"]' } } },
);
export const extended: readonly string[] = [
  northwindSelect.northwindBadge.className,
  northwindSelect.northwindBadge.is.side.any,
  northwindSelect.northwindBadge.when.northwindLoading,
  northwindSelect.popup.is.disabled,
  northwindSelect.popup.is.northwindTone.loud,
  northwindSelect.popup.is.side.top,
  northwindSelect.popup.not.northwindLoading,
];
export const extendedBlock: "acme-select" = northwindSelect.$extension.block;
northwindSelect.root; // error: Property 'root' does not exist
northwindSelect.northwindBadge.is.open; // error: Property 'open' does not exist
northwindSelect.popup.is.northwindTone.quiet; // error: Property 'quiet' does not exist
select.popup.is.northwindLoading; // error: Property 'northwindLoading' does not exist

// Joined with the block, annotated, and with a state that the block defines alike.
const both = { ...select, ...northwindSelect };
export const joined: readonly AnyPart[] = [both.root, both.popup, both.northwindBadge];
export const joinedState: string = both.popup.is.side.top + both.popup.is.northwindLoading;
const more = { label: { states: ["open"] } } as const satisfies PartSpecs;
export const labelled: Extension<typeof select, typeof more> = extendParts(select, more);
export const sameStates = extendParts(
  select,
  { label: { states: ["side", "mine"] } },
  { states: { mine: true, side: { values: ["top", "bottom"] } } },
);
export const sameState: string = sameStates.label.is.side.top + sameStates.label.is.mine;

extendParts(select, { popup: { states: ["opne"] } }); // error: Type '"opne"' is not assignable
extendParts(select, { popup: { states: ["busy"] } }, { states: { bussy: true } }); // error: Type '"busy"' is not assignable
extendParts(northwindSelect, { note: {} }); // error: Property '$block' is missing
extendParts({ popup: select.popup }, { note: {} }); // error
extendParts(select.popup, { note: {} }); // error: Property '$block' is missing
extendParts("acme-select", { note: {} }); // error
extendParts({ ...select, ...northwindSelect }, { note: {} }); // error: is not assignable to type '"pass the block alone"'
extendParts(select, { note: {} }, { name: "northwind" }); // error: 'name' does not exist
extendParts(select, { note: { stats: [] } }); // error
extendParts(select); // error

// The error of a missing state lists the states of the part.
select.root.is.disbled; // error: does not exist on type '{ readonly disabled: string; }'. Did you mean 'disabled'?
combo.option.when.opened; // error: readonly open: string;
