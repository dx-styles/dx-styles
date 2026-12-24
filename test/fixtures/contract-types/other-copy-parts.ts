// The kit has another copy of dx-styles, of another version. A line that ends
// in `// error` must fail to compile, with the text after it in the message, and
// every other line must compile.
import { searchFieldStyles, searchSelect, select, selectStyles } from "acme-kit";
import {
  type AnyPart,
  createTokenContract,
  css,
  extendParts,
  type Extension,
  type PartSpecs,
  recipe,
  type RecipeVariantProps,
  slotRecipe,
  splitSlotRecipeProps,
  type StateVocabulary,
} from "dx-styles";

const states = { northwindBusy: true } as const satisfies StateVocabulary;
const specs = {
  northwindBadge: { className: "northwind-select__badge", states: ["open"] },
  popup: { states: ["open", "northwindBusy"] },
} as const satisfies PartSpecs;
export const northwindSelect: Extension<typeof select, typeof specs, typeof states> = extendParts(
  select,
  specs,
  { states },
);

css({
  [northwindSelect.popup.is.northwindBusy]: { color: "red" },
  [northwindSelect.popup.not.open]: { color: "green" },
  [northwindSelect.popup.is.size.large]: { color: "blue" },
  [`${northwindSelect.northwindBadge.when.open} &`]: { color: "navy" },
  [searchSelect.popup.is.searching]: { color: "teal" },
});
const parts = { ...select, ...searchSelect };
export const handles: readonly AnyPart[] = [parts.root, parts.searchField, northwindSelect.popup];
createTokenContract({ gap: null }, { declaredOn: [northwindSelect.popup], prefix: "northwind" });
const props: RecipeVariantProps<typeof selectStyles> = { size: "sm" };
export const classes: readonly string[] = [
  selectStyles(splitSlotRecipeProps(selectStyles, { id: "x", ...props }).variantProps).fade,
  searchFieldStyles({ on: true }),
  slotRecipe({ parts: select, slots: ["fade"], base: { popup: { gap: 0 } } })().popup,
  recipe({ part: searchSelect.searchField })(),
];

extendParts(select, { popup: { states: ["opne"] } }); // error: Type '"opne"' is not assignable
extendParts(searchSelect, { note: {} }); // error: Property '$block' is missing
northwindSelect.popup.is.searching; // error: Property 'searching' does not exist
northwindSelect.root; // error: Property 'root' does not exist
selectStyles({ size: "md" }); // error: Type '"md"' is not assignable
selectStyles().inner; // error: Property 'inner' does not exist
slotRecipe({ parts: select, base: { popop: { gap: 0 } } }); // error: 'popop' does not exist
slotRecipe({ parts: searchSelect }); // error: is not assignable
