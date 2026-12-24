import { css, slotRecipe } from "dx-styles";

import { accent, tokens } from "../theme/contract";

export const header = slotRecipe({
  slots: ["root", "inner", "brand", "nav", "link", "theme"],
  base: {
    root: {
      position: "sticky",
      top: 0,
      zIndex: 10,
      backgroundColor: tokens.color.paper,
    },
    inner: {
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      gap: "16px",
      minHeight: "68px",
    },
    brand: {
      display: "inline-flex",
      alignItems: "center",
      gap: "11px",
      minHeight: "44px",
      fontSize: "21px",
      fontStretch: "85%",
      fontWeight: 700,
      letterSpacing: "-0.02em",
      textDecoration: "none",
      whiteSpace: "nowrap",
      "& svg": { flex: "none", "@media (max-width: 380px)": { display: "none" } },
    },
    nav: {
      display: "flex",
      alignItems: "center",
      gap: "clamp(14px, 2.6vw, 34px)",
      fontSize: "16px",
      fontWeight: 500,
    },
    link: {
      display: "inline-flex",
      alignItems: "center",
      minHeight: "44px",
      borderBlock: "3px solid transparent",
      textDecoration: "none",
      "&:hover": { borderBottomColor: tokens.color.rule },
      '&[aria-current="true"]': { borderBottomColor: accent.base },
    },
    theme: {
      display: "grid",
      placeItems: "center",
      width: "44px",
      height: "44px",
      marginInlineEnd: "-12px",
    },
  },
  variants: {
    ruled: {
      true: { root: { borderBottom: `1px solid ${tokens.color.rule}` } },
      false: {},
    },
  },
  defaultVariants: { ruled: true },
});

export const themeIcon = css({
  width: "20px",
  height: "20px",
  border: "2px solid currentColor",
  borderRadius: "50%",
  backgroundImage: "linear-gradient(90deg, currentColor 50%, transparent 50%)",
});
