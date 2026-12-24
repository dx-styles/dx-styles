// The declarations of a kit with a block and an extension of it.
import type { Block, Extension } from "dx-styles";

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
