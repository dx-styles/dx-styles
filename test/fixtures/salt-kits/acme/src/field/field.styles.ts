import { slotRecipe } from "dx-styles";

export const field = slotRecipe({
  slots: ["root", "label", "control"],
  base: {
    root: { display: "grid" },
    label: { fontWeight: 600 },
    control: { borderTopStyle: "solid", borderTopWidth: "2px", borderTopColor: "rgb(0, 0, 0)" },
  },
  variants: {
    state: {
      valid: { control: { borderTopColor: "rgb(0, 100, 0)" } },
      invalid: { control: { borderTopColor: "rgb(255, 0, 0)" }, label: { color: "rgb(139, 0, 0)" } },
    },
    size: { sm: { root: { paddingTop: "2px" } }, lg: { root: { paddingTop: "14px" } } },
  },
  compoundVariants: [
    { state: "invalid", size: "lg", css: { root: { borderLeftStyle: "solid", borderLeftWidth: "5px" } } },
  ],
  defaultVariants: { state: "valid", size: "sm" },
});
