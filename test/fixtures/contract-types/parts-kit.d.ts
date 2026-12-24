// The declarations of a kit with a block, an extension of it and recipes over its parts.
import type { Block, Extension, Recipe, SlotRecipe } from "dx-styles";

export declare const select: Block<
  "acme-select",
  { readonly open: { readonly value: "open"; readonly attribute: "data-state" }; readonly side: readonly ["top", "bottom"] },
  {
    readonly popup: { readonly states: readonly ["side"]; readonly localStates: { readonly size: readonly ["small", "large"] } };
    readonly root: { readonly states: readonly ["open"] };
  }
>;
export declare const searchSelect: Extension<
  typeof select,
  { readonly popup: { readonly states: readonly ["searching"] }; readonly searchField: { readonly states: readonly ["open"] } },
  { readonly searching: true }
>;
export declare const selectStyles: SlotRecipe<
  "fade" | "popup" | "root",
  { readonly size: { readonly sm: { readonly popup: { readonly gap: 0 } } } }
>;
export declare const searchFieldStyles: Recipe<{ readonly on: { readonly true: {} } }>;
