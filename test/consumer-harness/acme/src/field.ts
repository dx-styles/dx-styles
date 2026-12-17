import { slotRecipe } from "dx-styles";

export const field = slotRecipe({
  slots: ["root", "label"],
  base: {
    root: { display: "grid", gap: 4 },
    label: { fontWeight: 600 },
  },
  variants: {
    size: {
      sm: { label: { fontSize: 12 } },
      md: { label: { fontSize: 14 } },
    },
  },
  defaultVariants: { size: "md" },
});
