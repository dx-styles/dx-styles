// The declarations of a kit with style handles that name what its recipes take.
import type { Recipe, RecipeStyleHandles, SlotRecipeStyleHandles, StyleHandle } from "dx-styles";

export declare const grid: Recipe<{ columns: { 2: { gap: number } } }>;
export declare const chip: StyleHandle;
export declare const buttonHandles: RecipeStyleHandles<{
  on?: boolean | "true" | undefined;
  size?: "lg" | "sm" | undefined;
}>;
export declare const cardHandles: SlotRecipeStyleHandles<
  "root" | "title",
  { size?: "sm" | undefined }
>;
