import {
  recipe,
  type RecipeVariantProps,
  slotRecipe,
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
