// The style handles of recipes, typed by what the recipe takes. A line that ends in
// `// error` must fail to compile, with the text after it in the message, and every other
// line must compile.
import {
  createRecipeStyleHandles,
  createSlotRecipeStyleHandles,
  css,
  defineParts,
  type Recipe,
  recipe,
  type RecipeStyleHandles,
  type RecipeVariantProps,
  type SlotRecipe,
  slotRecipe,
  type SlotRecipeStyleHandles,
  type StyleHandle,
  type VariantDefinitions,
} from "dx-styles";

type Same<TLeft, TRight> =
  (<T>() => T extends TLeft ? 1 : 2) extends <T>() => T extends TRight ? 1 : 2 ? true : false;

const size = { lg: { gap: 1 }, sm: { gap: 2 } };
const button = recipe({ variants: { columns: { 2: { gap: 3 } }, on: { true: { gap: 4 } }, size } });
const card = slotRecipe({
  slots: ["root", "title"],
  variants: { size: { sm: { root: { gap: 1 } } } },
});
const plain = recipe({ base: { gap: 0 } });
const select = defineParts("acme-select", { root: {}, trigger: {} });
const selectStyles = slotRecipe({
  parts: select,
  slots: ["fade"],
  variants: { size: { sm: { trigger: { gap: 1 } } } },
});
const buttonHandles = createRecipeStyleHandles(button);
const cardHandles = createSlotRecipeStyleHandles(card);
const selectHandles = createSlotRecipeStyleHandles(selectStyles);

export const same: [
  Same<typeof buttonHandles.root, StyleHandle>,
  Same<typeof buttonHandles.variants.size.sm, StyleHandle>,
  Same<typeof buttonHandles.variants.on.true, StyleHandle>,
  Same<(typeof buttonHandles.variants.columns)["2"], StyleHandle>,
  Same<typeof cardHandles.slots.title, StyleHandle | undefined>,
  Same<typeof cardHandles.variants.size.sm.title, StyleHandle | undefined>,
  Same<typeof selectHandles.slots.trigger, StyleHandle | undefined>,
  Same<typeof selectHandles.variants.size.sm.fade, StyleHandle | undefined>,
] = [true, true, true, true, true, true, true, true];
css(buttonHandles.variants.size.sm, cardHandles.slots.title, { gap: 0 });

// A misspelled name.
buttonHandles.variants.sizze; // error TS2551: Property 'sizze' does not exist on type '{ readonly
buttonHandles.variants.size.xl; // error TS2339: Property 'xl' does not exist
buttonHandles.variants.on.false; // error TS2339: Property 'false' does not exist
buttonHandles.variants.columns["3"]; // error TS7053: Property '3' does not exist
cardHandles.slots.titel; // error TS2551: Did you mean 'title'?
cardHandles.variants.sizze; // error TS2551: Property 'sizze' does not exist on type '{ readonly
cardHandles.variants.size.xl; // error TS2339: Property 'xl' does not exist
cardHandles.variants.size.sm.titel; // error TS2551: Did you mean 'title'?
selectHandles.slots.triger; // error TS2551: Did you mean 'trigger'?
selectHandles.variants.size.sm.fad; // error TS2551: Did you mean 'fade'?

// The same with the recipe written in the call.
createRecipeStyleHandles(recipe({ variants: { size } })).variants.size.xl; // error TS2339: Property 'xl' does not exist
createSlotRecipeStyleHandles(slotRecipe({ slots: ["title"] })).slots.titel; // error TS2551: Did you mean 'title'?
createSlotRecipeStyleHandles(slotRecipe({ parts: select, slots: ["fade"] })).slots.fad; // error TS2551: Did you mean 'fade'?

// A recipe without variants has no handle of one.
createRecipeStyleHandles(plain).variants.size; // error TS2339: Property 'size' does not exist
createRecipeStyleHandles(recipe({ part: select.root })).variants.size; // error TS2339: Property 'size' does not exist
createSlotRecipeStyleHandles(slotRecipe({ slots: ["root"] })).variants.size; // error TS2339: Property 'size' does not exist
createSlotRecipeStyleHandles(slotRecipe({ parts: select })).variants.size; // error TS2339: Property 'size' does not exist

// Annotations: with what the recipe takes, and without it, as in 1.x.
export const annotated: RecipeStyleHandles<RecipeVariantProps<typeof button>> =
  createRecipeStyleHandles(button);
export const annotatedSlots: SlotRecipeStyleHandles<
  "root" | "title",
  RecipeVariantProps<typeof card>
> = createSlotRecipeStyleHandles(card);
annotated.variants.size.xl; // error TS2339: Property 'xl' does not exist
annotatedSlots.slots.titel; // error TS2551: Did you mean 'title'?
export const wrongAxis: RecipeStyleHandles<{ sizze?: "sm" }> = buttonHandles; // error TS2322: Property 'sizze' is missing
export const wrongValue: RecipeStyleHandles<{ size?: "xl" }> = buttonHandles; // error TS2322: Property 'xl' is missing
type OfTitel = SlotRecipeStyleHandles<"root" | "titel", { size?: "sm" }>;
export const wrongSlot: OfTitel = cardHandles; // error TS2322: Property 'titel' is missing
export const wrongSlots: OfTitel["slots"] = cardHandles.slots; // error: Property 'titel' is missing
export const wrongValues: OfTitel["variants"] = cardHandles.variants; // error: Property 'titel' is missing
// TypeScript takes the handles of a recipe without variants here. Reading one stops the build.
export const noVariants: RecipeStyleHandles<RecipeVariantProps<typeof button>> =
  createRecipeStyleHandles(plain);
export const handles: readonly RecipeStyleHandles[] = [
  buttonHandles,
  createRecipeStyleHandles(plain),
];
export const slotHandles: readonly SlotRecipeStyleHandles[] = [cardHandles, selectHandles];
export function rootOf<TVariants extends VariantDefinitions>(
  value: Recipe<TVariants>,
): StyleHandle {
  return createRecipeStyleHandles(value).root;
}

// What is no recipe of the kind, and what is no handle.
declare const classes: Record<string, string>;
createRecipeStyleHandles(card); // error TS2345
createSlotRecipeStyleHandles(button); // error TS2345
export const none: StyleHandle = {}; // error TS2741: Property '__dxStyles' is missing
export const map: StyleHandle = classes; // error TS2741: Property '__dxStyles' is missing
export const style: StyleHandle = { gap: 0 }; // error TS2353: 'gap' does not exist
export const className: StyleHandle = css({ gap: 0 }); // error TS2322
export const part: StyleHandle = select.root; // error TS2741: Property '__dxStyles' is missing

// What compiled with 1.x, and what to write.
declare const name: string;
declare const value: "lg" | "sm";
declare const untyped: any;
buttonHandles.variants.size[name]; // error TS7053: 'string' can't be used to index type
cardHandles.slots[name]; // error TS7053: 'string' can't be used to index type
buttonHandles.variants.size[value];
handles[0].variants.size[name];
slotHandles[0].slots[name];
const link = createRecipeStyleHandles(recipe({ variants: { size } }));
export const linkAsButton: typeof buttonHandles = link; // error TS2322
export const linkAsAny: RecipeStyleHandles = link;
type Returned = ReturnType<typeof createRecipeStyleHandles>;
export const sizes = (returned: Returned) => returned.variants.size; // error TS2339: Property 'size' does not exist
export function classesOf<TVariants extends VariantDefinitions>(
  value: Recipe<TVariants>,
): readonly string[] {
  const inferred = createRecipeStyleHandles(value);
  const any: RecipeStyleHandles = inferred;
  const axes = Object.entries(inferred.variants);
  axes.map(([, axis]) => Object.entries(axis).map(([, it]) => css(it))); // error TS2345: Argument of type 'unknown'
  return Object.entries(any.variants).flatMap(([, axis]) =>
    Object.entries(axis).map(([, it]) => css(it)),
  );
}
export function rootOfSlots<TSlot extends string>(value: SlotRecipe<TSlot>): string {
  const inferred = createSlotRecipeStyleHandles(value);
  const any: SlotRecipeStyleHandles = inferred;
  inferred.slots.root; // error TS2339: Property 'root' does not exist
  return css(any.slots.root);
}
const typed = slotRecipe<"root">({ slots: ["root"], variants: { size: { sm: {} } } });
createSlotRecipeStyleHandles(typed).variants.size; // error TS2339: Property 'size' does not exist
createRecipeStyleHandles(untyped).variants.size.sm;
createSlotRecipeStyleHandles(untyped).variants.size.sm.root;
createRecipeStyleHandles<{ size: { sm: object } }>(button); // error TS2345
createSlotRecipeStyleHandles<"root" | "title", { size: { sm: object } }>(card); // error TS2345
