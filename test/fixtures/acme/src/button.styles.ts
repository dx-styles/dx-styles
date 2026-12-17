import { recipe } from "dx-styles";

// Base, two axes and a compound variant that all set `color`: the later rule has to win.
export const button = recipe({
  base: { color: "rgb(10, 10, 10)", padding: "4px" },
  variants: {
    size: {
      sm: { color: "rgb(20, 20, 20)", fontSize: "12px" },
      lg: { color: "rgb(30, 30, 30)", fontSize: "16px" },
    },
    tone: {
      strong: { color: "rgb(40, 40, 40)" },
      plain: { color: "rgb(50, 50, 50)" },
    },
  },
  compoundVariants: [
    { size: "sm", tone: "strong", css: { color: "rgb(60, 60, 60)" } },
  ],
});
