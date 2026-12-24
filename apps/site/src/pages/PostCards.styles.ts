import { slotRecipe } from "dx-styles";

import { accent, tokens } from "../theme/contract";

export const postCards = slotRecipe({
  slots: ["root", "card", "title", "date", "body"],
  base: {
    root: {
      display: "grid",
      gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
      gap: "48px clamp(24px, 3vw, 48px)",
      marginTop: "clamp(32px, 4vw, 52px)",
      "@media (max-width: 860px)": { gridTemplateColumns: "minmax(0, 1fr)" },
    },
    card: {
      position: "relative",
      display: "flex",
      flexDirection: "column",
      gap: "10px",
      "&:hover a": { textDecorationColor: accent.base },
    },
    title: {
      marginTop: "12px",
      fontSize: "24px",
      fontStretch: "85%",
      lineHeight: 1.18,
      "& a": {
        textDecorationColor: "transparent",
        textDecorationThickness: "3px",
        textUnderlineOffset: "4px",
      },
      "& a::after": { content: '""', position: "absolute", inset: 0 },
    },
    date: { color: tokens.color.muted, fontSize: "15px" },
    body: { color: tokens.color.muted },
  },
});
