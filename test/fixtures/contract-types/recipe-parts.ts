// Recipes over the parts of a block. A line that ends in `// error` must fail to
// compile, with the text after it in the message, and every other line must compile.
import {
  type AnyPart,
  type Block,
  type BlockMeta,
  createSlotRecipeStyleHandles,
  defineParts,
  extendParts,
  type Recipe,
  recipe,
  type RecipeConfig,
  type RecipeVariantProps,
  type SlotRecipe,
  slotRecipe,
  type SlotRecipeConfig,
  splitSlotRecipeProps,
  type StylePart,
} from "dx-styles";

const select = defineParts(
  "acme-select",
  { root: {}, trigger: { states: ["open"] }, value: {} },
  { states: { open: true } },
);
const badge = extendParts(select, { badge: {} });

type Same<TLeft, TRight> =
  (<T>() => T extends TLeft ? 1 : 2) extends <T>() => T extends TRight ? 1 : 2 ? true : false;
type SlotsOf<TRecipe extends (...args: never) => unknown> = keyof ReturnType<TRecipe>;

export const all = slotRecipe({
  parts: select,
  base: { trigger: { color: "red", [select.trigger.is.open]: { gap: 0 } } },
  variants: { size: { sm: { trigger: { gap: 0 } }, md: {} }, on: { true: {} } },
  compoundVariants: [{ on: false, size: "sm", css: { value: { gap: 0 } } }],
  defaultVariants: { on: false, size: "sm" },
});
export const own = slotRecipe({
  parts: select,
  slots: ["fade", "inner"],
  base: { fade: { gap: 0 }, root: { gap: 0 } },
});
export const slotsAlone = slotRecipe({
  slots: ["a", "b"],
  base: { a: { gap: 0 } },
  variants: { size: { sm: { b: { gap: 0 } } } },
});
export const one = recipe({
  part: select.trigger,
  base: { gap: 0 },
  variants: { tone: { a: {}, b: {} } },
});
export const alone: Recipe<Record<never, never>> = recipe({ part: badge.badge });

export const same: [
  Same<SlotsOf<typeof all>, "root" | "trigger" | "value">,
  Same<RecipeVariantProps<typeof all>["size"], "md" | "sm" | undefined>,
  Same<SlotsOf<typeof own>, "fade" | "inner" | "root" | "trigger" | "value">,
  Same<SlotsOf<typeof slotsAlone>, "a" | "b">,
  Same<RecipeVariantProps<typeof one>["tone"], "a" | "b" | undefined>,
] = [true, true, true, true, true];
export const annotated: SlotRecipe<"root" | "trigger" | "value", { size: { sm: {} } }> = slotRecipe(
  { parts: select, variants: { size: { sm: {} } } },
);
createSlotRecipeStyleHandles(own);
splitSlotRecipeProps(all, { id: "x", size: "sm" }).variantProps.size;

// What compiled before a recipe could have parts.
const names = ["a", "b"] as const;
slotRecipe({
  slots: names,
  base: { b: { gap: 0 } },
  compoundVariants: [{ on: true, css: { b: { gap: 0 } } }],
  variants: { on: { true: { a: { gap: 0 } } } },
});
slotRecipe<"a">({ slots: ["a"], base: { a: { gap: 0 } } });
slotRecipe<"a", { size: { sm: { a: { gap: number } } } }>({
  slots: ["a"],
  variants: { size: { sm: { a: { gap: 0 } } } },
});
export function wrap<
  TSlot extends string,
  TVariants extends Record<string, Record<string, Partial<Record<TSlot, StylePart>>>>,
>(config: SlotRecipeConfig<TSlot, TVariants>): SlotRecipe<TSlot, TVariants> {
  return slotRecipe(config);
}
const config: SlotRecipeConfig<"a"> = { slots: ["a"] };
export const fromConfig: [Same<SlotsOf<ReturnType<typeof fromAnnotated>>, "a">] = [true];
function fromAnnotated() {
  return slotRecipe(config);
}
// A component of a library that takes the part from its caller.
export const surface = (part: AnyPart) => recipe({ part, base: { gap: 0 } });
export const partConfig: RecipeConfig = { part: select.root };

slotRecipe({ parts: select, base: { triger: { gap: 0 } } }); // error: 'triger' does not exist
slotRecipe({ parts: select, slots: ["fade"], base: { fad: { gap: 0 } } }); // error: 'fad' does not exist
slotRecipe({ parts: select, variants: { size: { sm: { triger: { gap: 0 } } } } }); // error: 'triger' does not exist
slotRecipe({ parts: select, slots: ["fade"], variants: { size: { sm: { fade: {}, trigger: {}, triger: {} } } } }); // error: 'triger' does not exist
slotRecipe({ parts: select, compoundVariants: [{ size: "sm", css: { trigr: {} } }], variants: { size: { sm: {} } } }); // error: 'trigr' does not exist
slotRecipe({ parts: select, compoundVariants: [{ size: "md", css: {} }], variants: { size: { sm: {} } } }); // error: Type '"md"' is not assignable to type '"sm"'
slotRecipe({ parts: select, defaultVariants: { size: "md" }, variants: { size: { sm: {} } } }); // error: Type '"md"' is not assignable to type '"sm"'
slotRecipe({ parts: select, defaultVariant: {} }); // error: 'defaultVariant' does not exist
slotRecipe({ parts: select, base: { $block: { gap: 0 } } }); // error: '$block' does not exist
slotRecipe({ parts: select.trigger }); // error: Property '$block' is missing
slotRecipe({ parts: { trigger: select.trigger } }); // error: 'trigger' does not exist
slotRecipe({ parts: badge }); // error: is not assignable to type '{ readonly $block: object; }
slotRecipe({ slots: ["a"], base: { b: { gap: 0 } } }); // error: 'b' does not exist
slotRecipe<"a">({ slots: ["a"], variants: { size: { sm: { b: { gap: 0 } } } } }); // error: 'b' does not exist
slotRecipe<"a">({ slots: ["a"], variants: { size: { sm: { a: 5 } } } }); // error: Type 'number' is not assignable to type 'StylePart'
slotRecipe({ base: {} }); // error: Argument of type '{ base: {}; }' is not assignable
recipe({ part: select }); // error: is not assignable to type 'AnyPart
recipe({ part: select.trigger.className }); // error: Type 'string' is not assignable to type 'AnyPart'
recipe({ part: select.triger }); // error: Property 'triger' does not exist
recipe({ part: select.trigger, defaultVariants: { size: "md" }, variants: { size: { sm: {} } } }); // error: Type '"md"' is not assignable to type '"sm"'
all({ size: "xl" }); // error: Type '"xl"' is not assignable
all().fade; // error: Property 'fade' does not exist
own().triger; // error: Property 'triger' does not exist

// Helpers over any block, and a block joined with its extension, which only an application spreads.
export function overParts<TParts extends { readonly $block: object }>(parts: TParts) {
  return slotRecipe({ parts, base: {} });
}
export function overBlock<TBlock extends string, TVocab, TSpecs>(
  parts: Block<TBlock, TVocab, TSpecs>,
) {
  return slotRecipe({ parts });
}
export function withNote<TBlock extends string, TVocab, TSpecs>(block: {
  readonly $block: BlockMeta<TBlock, TVocab, TSpecs>;
}) {
  return extendParts(block, { acmeNote: { className: "acme-note" } });
}
export const helped: readonly string[] = [
  overParts(select)().trigger,
  overBlock(select)().trigger,
  withNote(select).acmeNote.className,
];
slotRecipe({ parts: { ...select, ...badge } }); // error: is not assignable to type '"pass the block alone"'
