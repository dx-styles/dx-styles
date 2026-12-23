import { recipe } from "dx-styles";

import { tokens } from "./tokens.styles";

export const button = recipe({
  base: {
    display: "inline-flex",
    borderRadius: tokens.radius.control,
    fontWeight: 600,
  },
  variants: {
    tone: {
      primary: {
        backgroundColor: tokens.color.brand,
        color: tokens.color.onBrand,
      },
      neutral: {
        backgroundColor: "rgb(229, 231, 235)",
        color: "rgb(17, 24, 39)",
      },
    },
    size: {
      sm: { padding: "2px 8px" },
      md: { padding: "6px 14px" },
    },
  },
  defaultVariants: { tone: "primary", size: "md" },
});
