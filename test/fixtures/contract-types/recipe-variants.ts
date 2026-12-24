// What a recipe takes, and the props of a component that has one. A line that ends in
// `// error` must fail to compile, with the text after it in the message, and every other
// line must compile.
import {
  type Recipe,
  recipe,
  type RecipeConfig,
  type RecipeVariantProps,
  type SlotRecipe,
  slotRecipe,
  type SlotRecipeConfig,
  type SlotVariantDefinitions,
  type SlotVariantSelection,
  splitRecipeProps,
  splitSlotRecipeProps,
  type StylePart,
  type VariantDefinitions,
  type VariantSelection,
} from "dx-styles";

const button = recipe({
  base: { gap: 0 },
  variants: {
    columns: { 1: { gap: 1 }, 2: { gap: 2 } },
    on: { true: { gap: 3 } },
    size: { lg: { gap: 4 }, sm: { gap: 5 } },
  },
});
const card = slotRecipe({
  slots: ["root", "title"],
  base: { root: { gap: 0 } },
  variants: { size: { sm: { root: { gap: 1 } } } },
});
const plain = recipe({ base: { gap: 0 } });

// The key `2` of an axis is the value "2".
button({ columns: "2" });
splitRecipeProps(button, { columns: "2" });
recipe({
  compoundVariants: [{ columns: "2", css: { gap: 0 } }],
  defaultVariants: { columns: "2" },
  variants: { columns: { 2: { gap: 0 } } },
});
export const columns: VariantSelection<{ columns: { 2: { gap: number } } }> = { columns: "2" };
button({ columns: 2 }); // error TS2322: Type 'number' is not assignable
button({ columns: "3" }); // error TS2322: Type '"3"' is not assignable

// No value but text and a boolean. A later version may take more.
button({ size: null }); // error TS2322: Type 'null' is not assignable
button({ size: {} }); // error TS2322: Type '{}' is not assignable
button({ size: ["sm"] }); // error TS2322: Type 'string[]' is not assignable
button({ on: 1 }); // error TS2322: Type 'number' is not assignable

// A recipe without variants takes any selection, and splits no prop off.
plain({ size: "sm" });
export const id: string = splitRecipeProps(plain, { id: "x" }).otherProps.id;
splitRecipeProps(plain, { id: "x" }).variantProps.size; // error TS2339: Property 'size' does not exist

// A component passes its props on, so a value that the recipe does not have is an error.
splitRecipeProps(button, { size: "xl" as const }); // error TS2322: Type '"xl"' is not assignable
splitSlotRecipeProps(card, { size: "xl" as const }); // error TS2322: Type '"xl"' is not assignable

// The other props keep the types that a button has for them.
interface ButtonProps {
  readonly hidden?: true;
  readonly id?: string;
  readonly type?: "button" | "submit";
}
declare const buttonProps: ButtonProps & RecipeVariantProps<typeof button>;
export const htmlProps: readonly ButtonProps[] = [
  splitRecipeProps(button, { type: "button", ...buttonProps }).otherProps,
  splitRecipeProps(button, { ...buttonProps, hidden: true, type: "submit" }).otherProps,
  splitRecipeProps(plain, { type: buttonProps.id === "x" ? "button" : "submit" }).otherProps,
  splitSlotRecipeProps(card, { hidden: true, size: "sm", type: "button" }).otherProps,
];

// Any recipe, and helpers over any recipe.
export const recipes: readonly Recipe[] = [button, plain];
export const slotRecipes: readonly SlotRecipe[] = [card];
export const cards: SlotRecipe<"root" | "title"> = card;
export function split<TVariants extends VariantDefinitions, TProps extends object>(
  value: Recipe<TVariants>,
  props: TProps & VariantSelection<TVariants>,
): string {
  return value(splitRecipeProps(value, props).variantProps);
}
export function selected<TVariants extends VariantDefinitions>(
  value: Recipe<TVariants>,
  selection: VariantSelection<TVariants>,
): string {
  return value(splitRecipeProps(value, selection).variantProps);
}
export function selectedSlots<
  TSlot extends string,
  TVariants extends SlotVariantDefinitions<TSlot>,
>(
  value: SlotRecipe<TSlot, TVariants>,
  selection: SlotVariantSelection<TVariants>,
): Record<TSlot, string> {
  return value(splitSlotRecipeProps(value, selection).variantProps);
}
export function splitObject<TRecipe extends Recipe<any>>(value: TRecipe, props: object): object {
  return splitRecipeProps(value, props).otherProps;
}
export function valueOf<TVariants extends VariantDefinitions, TAxis extends keyof TVariants>(
  value: keyof TVariants[TAxis] & string,
): VariantSelection<TVariants>[TAxis] {
  return value;
}
export function slotsOf<TSlot extends string>(slots: readonly TSlot[]): SlotRecipe<TSlot> {
  return slotRecipe({ slots });
}
export function wrap<TVariants extends VariantDefinitions>(
  config: RecipeConfig<TVariants>,
): Recipe<TVariants> {
  return recipe(config);
}
export type SelectionOf<T> = T extends Recipe<infer V> ? VariantSelection<V> : never;
export type SlotSelectionOf<T> =
  T extends SlotRecipe<string, infer V> ? SlotVariantSelection<V> : never;
export type SizeOf<T> = T extends Recipe<infer V> ? keyof V["size"] : never;
export const selections: readonly [
  SelectionOf<typeof button>,
  SlotSelectionOf<typeof card>,
  { readonly size: SizeOf<typeof button> },
] = [{ size: "lg" }, { size: "sm" }, { size: "lg" }];
export const axesOf = (
  config: RecipeConfig<{ size: { sm: object } }>,
  slotConfig: SlotRecipeConfig<"root", { size: { sm: object } }>,
) => [
  config.variants?.sizze, // error TS2551: Did you mean 'size'?
  slotConfig.variants?.sizze, // error TS2551: Did you mean 'size'?
];

// The variants of a recipe, where the recipe itself stands: `RecipeVariantProps` takes that.
export type Selection = VariantSelection<typeof button>; // error TS2344
export type SlotSelection = SlotVariantSelection<typeof card>; // error TS2344
export type Copy = Recipe<typeof button>; // error TS2344
export type SlotCopy = SlotRecipe<"root", typeof card>; // error TS2344

// What compiled with 1.x, and what to write.
declare const untyped: any;
const typed = slotRecipe<"root">({ slots: ["root"], variants: { size: { sm: {} } } });
type TypedProps = RecipeVariantProps<typeof typed> & { readonly id?: string };
export const typedProps: TypedProps = { size: "sm" }; // error TS2353: 'size' does not exist
export const typedClass = (props: TypedProps) => typed({ size: props.size }); // error TS2339: Property 'size' does not exist
splitSlotRecipeProps(typed, { size: "sm" }).variantProps.size; // error TS2339: Property 'size' does not exist
typed({ size: 5 });
splitRecipeProps(untyped, { size: "sm" }).variantProps.size; // error TS2339: Property 'size' does not exist on type 'object'
splitRecipeProps(untyped as typeof button, { size: "sm" }).variantProps.size;
const small = recipe({ variants: { size: { sm: {} } } });
splitRecipeProps<{ size: { sm: StylePart } }, object>(small, {}); // error TS2345
splitSlotRecipeProps<"root", { size: { sm: object } }, object>(card, {}); // error TS2558: Expected 2 type arguments, but got 3
export type ConfigOf<T> = T extends Recipe<infer V> ? RecipeConfig<V> : never; // error TS2344: Type 'V' does not satisfy the constraint
export type NewConfigOf<T> =
  T extends Recipe<infer V extends VariantDefinitions> ? RecipeConfig<V> : never;
export type NewSlotConfigOf<T> =
  T extends SlotRecipe<infer TSlot, infer V extends SlotVariantDefinitions<string>>
    ? SlotRecipeConfig<TSlot, V>
    : never;
export const config: NewConfigOf<typeof button> = { defaultVariants: { size: "sm" } };
export const slotConfig: NewSlotConfigOf<typeof card> = {
  defaultVariants: { size: "sm" },
  slots: ["root", "title"],
};
