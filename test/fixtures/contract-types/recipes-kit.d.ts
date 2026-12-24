// The declarations of a kit with recipes and with style handles, as 1.7.1 prints them too.
import type {
  Recipe,
  RecipeStyleHandles,
  SlotRecipe,
  SlotRecipeStyleHandles,
  StyleHandle,
} from "dx-styles";

export declare const button: Recipe<{
  on: { true: { gap: number } };
  size: { lg: { gap: number }; sm: { gap: number } };
}>;
export declare const card: SlotRecipe<
  "root" | "title",
  { size: { sm: { root: { gap: number } } } }
>;
export declare const grid: Recipe<{ columns: { 2: { gap: number } } }>;
export declare const chip: StyleHandle;
export declare const buttonHandles: RecipeStyleHandles;
export declare const cardHandles: SlotRecipeStyleHandles;
