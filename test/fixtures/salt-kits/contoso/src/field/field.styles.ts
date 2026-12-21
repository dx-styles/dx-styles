import { slotRecipe } from "dx-styles";

export const field = slotRecipe({
  slots: ["root", "label", "control"],
  base: {
    root: { display: "grid" },
    label: { fontWeight: 300 },
    control: { borderTopStyle: "solid", borderTopWidth: "2px", borderTopColor: "rgb(0, 0, 128)" },
  },
  variants: {
    state: {
      valid: { control: { borderTopColor: "rgb(46, 139, 87)" } },
      invalid: { control: { borderTopColor: "rgb(255, 165, 0)" }, label: { color: "rgb(210, 105, 30)" } },
    },
    size: { sm: { root: { paddingTop: "3px" } }, lg: { root: { paddingTop: "23px" } } },
  },
  compoundVariants: [
    { state: "invalid", size: "lg", css: { root: { borderLeftStyle: "solid", borderLeftWidth: "11px" } } },
  ],
  defaultVariants: { state: "valid", size: "sm" },
});
