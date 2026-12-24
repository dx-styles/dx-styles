import {
  createRecipeStyleHandles,
  createSlotRecipeStyleHandles,
  recipe,
  type RecipeConfig,
  type RecipeStyleHandles,
  type RecipeVariantProps,
  slotRecipe,
  type SlotRecipeConfig,
  splitRecipeProps,
  type VariantAttributes,
  variantAttributes,
} from "dx-styles";

import { overflowToolbar } from "./extensions.js";
import { toolbar } from "./parts.js";

/** The styles of the toolbar: an element for each part, and a private one. */
export const toolbarStyles = slotRecipe({
  parts: toolbar,
  slots: ["fade"],
  base: { fade: { opacity: 0 }, root: { [toolbar.root.is.vertical]: { display: "grid" } } },
  variants: { size: { sm: { item: { gap: 0 } }, md: {} } },
});
export const plainToolbarStyles = slotRecipe({ parts: toolbar });
export const toolbarItemStyles = recipe({ part: toolbar.item, base: { gap: 0 } });
export const overflowMenuStyles = recipe({
  part: overflowToolbar.overflowMenu,
  variants: { tone: { danger: { color: "red" } } },
  variantAttributes: true,
});
type OverflowMenuVariants = RecipeVariantProps<typeof overflowMenuStyles>;
export const overflowMenuAttributes = (
  variants?: OverflowMenuVariants,
): VariantAttributes<OverflowMenuVariants> => variantAttributes(overflowMenuStyles, variants);
/** Takes any recipe that declares the option. TypeScript writes the type of the result. */
export const attributesOf = <TSelection extends object>(
  styles: (selection?: TSelection) => unknown,
  selection: TSelection,
) => variantAttributes(styles, selection);

/** Recipes without variants. */
export const separatorStyles = recipe({ base: { height: 1 } });
const separatorConfig: RecipeConfig = { base: { height: 1 } };
export const configuredSeparatorStyles = recipe(separatorConfig);
const fieldConfig: SlotRecipeConfig<"control" | "label"> = { slots: ["control", "label"] };
export const configuredFieldStyles = slotRecipe(fieldConfig);

/** Style handles for the applications. */
export const separatorHandles = createRecipeStyleHandles(separatorStyles);
export const toolbarHandles = createSlotRecipeStyleHandles(toolbarStyles);
export const overflowMenuHandles: RecipeStyleHandles<
  RecipeVariantProps<typeof overflowMenuStyles>
> = createRecipeStyleHandles(overflowMenuStyles);
export const gridHandles = createSlotRecipeStyleHandles(
  slotRecipe({
    slots: ["cell", "root"],
    variants: { columns: { 2: { root: { gap: 0 } } }, on: { true: { cell: { gap: 0 } } } },
  }),
);

/** A function of dx-styles with its types filled in. */
export const splitTone = splitRecipeProps<{ readonly tone?: "danger" }, { readonly id: string }>;
