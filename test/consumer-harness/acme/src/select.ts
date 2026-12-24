import { slotRecipe } from "dx-styles";

import { select } from "./parts.js";

/** The styles of the select. An application selects its variants on the popup by attributes. */
export const selectStyles = slotRecipe({
  parts: select,
  base: { popup: { display: "grid" } },
  variants: {
    size: { sm: { popup: { fontSize: 12 } }, md: { popup: { fontSize: 14 } } },
    modal: { true: { popup: { position: "fixed" } }, false: { popup: { position: "absolute" } } },
  },
  defaultVariants: { size: "md", modal: false },
  variantAttributes: ["popup"],
});
