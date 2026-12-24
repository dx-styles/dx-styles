// The kit has another copy of dx-styles, of another version. A line that ends
// in `// error` must fail to compile, with the text after it in the message, and
// every other line must compile.
import { buttonHandles, cardHandles, chip, grid } from "acme-kit";
import {
  createRecipeStyleHandles,
  css,
  type RecipeStyleHandles,
  type SlotRecipeStyleHandles,
  type StyleHandle,
} from "dx-styles";

css(chip, buttonHandles.variants.on.true, cardHandles.slots.title, { gap: 0 });
export const handles: readonly StyleHandle[] = [chip, buttonHandles.variants.size.sm];
export const bare: readonly [RecipeStyleHandles, SlotRecipeStyleHandles] = [
  buttonHandles,
  cardHandles,
];
export const typed: RecipeStyleHandles<{ size?: "lg" | "sm" }> = buttonHandles;
grid({ columns: "2" });
css(createRecipeStyleHandles(grid).variants.columns["2"], {});

buttonHandles.variants.sizze; // error TS2551: Property 'sizze' does not exist
buttonHandles.variants.size.xl; // error TS2339: Property 'xl' does not exist
cardHandles.slots.titel; // error TS2551: Did you mean 'title'?
cardHandles.variants.size.sm.titel; // error TS2551: Did you mean 'title'?
