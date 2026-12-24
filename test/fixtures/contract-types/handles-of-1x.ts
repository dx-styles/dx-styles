// The kit has the types of 1.7.1: `css()` takes its style handles, and the types of this
// version do not. A line that ends in `// error` must fail to compile, with the text after
// it in the message, and every other line must compile.
import { buttonHandles, cardHandles, chip, grid } from "acme-kit";
import {
  createRecipeStyleHandles,
  css,
  type RecipeStyleHandles,
  type SlotRecipeStyleHandles,
  type StyleHandle,
} from "dx-styles";

css(chip, buttonHandles.root, cardHandles.slots.title, { gap: 0 });
export const handle: StyleHandle = chip; // error TS2322: Property '__dxStyles' is optional
export const handles: RecipeStyleHandles = buttonHandles; // error TS2322
export const slotHandles: SlotRecipeStyleHandles = cardHandles; // error TS2322

// A recipe of 1.7.1 takes no value for a variant with the key 2.
const gridHandles = createRecipeStyleHandles(grid);
gridHandles.variants.columns["2"]; // error TS7053: Property '2' does not exist
const anyHandles: RecipeStyleHandles = gridHandles;
css(anyHandles.variants.columns["2"], {});
