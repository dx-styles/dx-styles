// `variantAttributes`, the option and the function. A line that ends in `// error` must fail to
// compile, with the text after it in the message, and every other line must compile.
import {
  defineParts,
  extendParts,
  type Recipe,
  recipe,
  type RecipeVariantProps,
  slotRecipe,
  splitSlotRecipeProps,
  type VariantAttributes,
  variantAttributes,
} from "dx-styles";

const select = defineParts("acme-select", { root: {}, trigger: {}, popup: {} });
const badge = extendParts(select, { badge: {} });

type Same<TLeft, TRight> =
  (<T>() => T extends TLeft ? 1 : 2) extends <T>() => T extends TRight ? 1 : 2 ? true : false;

export const styles = slotRecipe({
  parts: select,
  slots: ["fade"],
  variants: {
    size: { sm: { trigger: { gap: 1 } }, md: {}, "2xl": {} },
    fullWidth: { true: { root: { gap: 1 } } },
  },
  defaultVariants: { size: "md" },
  variantAttributes: ["trigger", "popup"],
});
// The names that the build writes: a digit starts no word, a capital does.
export const names = recipe({
  part: badge.badge,
  variants: {
    linkURL: { a: {} },
    step10: { a: {} },
    size2Up: { a: {} },
    "text-align": { a: {} },
    x: { a: {} },
  },
  variantAttributes: true,
});
const plain = recipe({ part: select.root, base: { gap: 1 }, variantAttributes: true });
slotRecipe({ parts: select, variantAttributes: undefined });
recipe({ part: select.root, variantAttributes: undefined });

export const chosen = variantAttributes(styles, { fullWidth: true, size: "sm" });
export const all = variantAttributes(names);
export const same: [
  Same<typeof chosen, { "data-size"?: string; "data-full-width"?: string }>,
  Same<typeof chosen, VariantAttributes<RecipeVariantProps<typeof styles>>>,
  Same<
    keyof typeof all,
    "data-link-url" | "data-size2-up" | "data-step10" | "data-text-align" | "data-x"
  >,
  Same<VariantAttributes, Partial<Record<`data-${string}`, string>>>,
] = [true, true, true, true];

// A component gives them on, and takes its selection from its props.
interface Props extends RecipeVariantProps<typeof styles> {
  readonly id: string;
}
export const attributesOf = (props: Props): VariantAttributes<RecipeVariantProps<typeof styles>> =>
  variantAttributes(styles, splitSlotRecipeProps(styles, props).variantProps);
export const spread: { "data-size"?: string; id: string } = { id: "x", ...chosen };
export const ofAnyRecipe = (any: Recipe): Partial<Record<`data-${string}`, string>> =>
  variantAttributes(any, { size: "sm" });
variantAttributes(plain);
variantAttributes(styles, undefined);
variantAttributes(styles, {});
variantAttributes(styles, { fullWidth: undefined, size: "2xl" });

variantAttributes(styles, { sise: "sm" }); // error: 'sise' does not exist in type
variantAttributes(styles, { sise: "sm", size: "sm" as const }); // error: 'sise' does not exist in type
variantAttributes(styles, { size: "lg" }); // error: Type '"lg"' is not assignable
variantAttributes(styles, { size: ["sm"] }); // error: is not assignable
variantAttributes(styles, { size: null }); // error: Type 'null' is not assignable
chosen["data-sise"]; // error: Property 'data-sise' does not exist
chosen["data-fullWidth"]; // error: Property 'data-fullWidth' does not exist
variantAttributes(select); // error: is not assignable to parameter of type '(selection?
slotRecipe({ parts: select, variantAttributes: ["triger"] }); // error: Type '"triger"' is not assignable to type '"popup" | "root" | "trigger"'
slotRecipe({ parts: select, variantAttributes: ["$block"] }); // error: Type '"$block"' is not assignable
slotRecipe({ parts: select, slots: ["fade"], variantAttributes: ["fade"] }); // error: Type '"fade"' is not assignable to type '"popup" | "root" | "trigger"'
slotRecipe({ parts: select, variantAttributes: "trigger" }); // error: Type 'string' is not assignable
slotRecipe({ parts: select, variantAttributes: true }); // error: is not assignable to type 'readonly ("popup" | "root" | "trigger")[]'
slotRecipe({ slots: ["a"], variantAttributes: ["a"] }); // error: is not assignable
recipe({ part: select.root, variantAttributes: ["root"] }); // error: is not assignable to type 'true'
recipe({ part: select.root, variantAttributes: false }); // error: Type 'false' is not assignable to type 'true'
