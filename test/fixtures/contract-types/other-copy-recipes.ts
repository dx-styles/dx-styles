// The kit has another copy of dx-styles, of another version. A line that ends
// in `// error` must fail to compile, with the text after it in the message, and
// every other line must compile.
import { button, buttonHandles, card, cardHandles, chip } from "acme-kit";
import {
  createRecipeStyleHandles,
  createSlotRecipeStyleHandles,
  css,
  type Recipe,
  type SlotRecipe,
  splitRecipeProps,
  splitSlotRecipeProps,
  type StyleHandle,
} from "dx-styles";

type Same<TLeft, TRight> =
  (<T>() => T extends TLeft ? 1 : 2) extends <T>() => T extends TRight ? 1 : 2 ? true : false;

const own = createRecipeStyleHandles(button);
const ownSlots = createSlotRecipeStyleHandles(card);
export const same: [
  Same<typeof own.variants.size.sm, StyleHandle>,
  Same<typeof own.variants.on.true, StyleHandle>,
  Same<typeof ownSlots.slots.title, StyleHandle | undefined>,
  Same<typeof ownSlots.variants.size.sm.root, StyleHandle | undefined>,
] = [true, true, true, true];
css(own.variants.size.sm, ownSlots.slots.title, { gap: 0 });
css(chip, buttonHandles.root, buttonHandles.variants.size.sm, cardHandles.slots.title, { gap: 0 });

const { otherProps, variantProps } = splitRecipeProps(button, { id: "x", size: "sm" });
export const props: readonly [string, "lg" | "sm" | undefined] = [otherProps.id, variantProps.size];
export const classes: readonly string[] = [
  button(variantProps),
  card(splitSlotRecipeProps(card, { id: "x", size: "sm" }).variantProps).title,
];
export const bare: readonly [Recipe, SlotRecipe<"root" | "title">] = [button, card];

own.variants.sizze; // error TS2551: Property 'sizze' does not exist
own.variants.size.xl; // error TS2339: Property 'xl' does not exist
ownSlots.slots.titel; // error TS2551: Did you mean 'title'?
ownSlots.variants.size.sm.titel; // error TS2551: Did you mean 'title'?
splitRecipeProps(button, { size: "xl" as const }); // error TS2322: Type '"xl"' is not assignable
splitSlotRecipeProps(card, { size: "xl" as const }); // error TS2322: Type '"xl"' is not assignable
