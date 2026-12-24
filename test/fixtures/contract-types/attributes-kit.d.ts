// The declarations of a kit that names the types of its own dx-styles.
import type { Recipe, SlotRecipe } from "dx-styles";

export declare const button: Recipe<{
  size: { sm: { gap: number }; md: {} };
  fullWidth: { true: {} };
}>;
export declare const select: SlotRecipe<"root" | "trigger", { textAlign: { start: {}; end: {} } }>;
