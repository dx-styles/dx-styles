import { slotRecipe } from "dx-styles";

import { accent, tokens } from "../theme/contract";

export const blogIndex = slotRecipe({
  slots: ["root", "intro", "list", "post", "title", "date", "body"],
  base: {
    root: { paddingBlock: "clamp(40px, 6vw, 84px) 128px" },
    intro: { marginBottom: "clamp(40px, 5vw, 64px)" },
    list: { display: "grid", gap: "clamp(48px, 6vw, 80px)" },
    post: {
      position: "relative",
      display: "grid",
      gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1.15fr)",
      gap: "24px clamp(24px, 4vw, 64px)",
      alignItems: "center",
      "@media (max-width: 760px)": { gridTemplateColumns: "minmax(0, 1fr)" },
      "&:hover h2 a": { textDecorationColor: accent.base },
    },
    title: {
      fontSize: "clamp(28px, 3.1vw, 42px)",
      fontStretch: "80%",
      letterSpacing: "-0.02em",
      lineHeight: 1.05,
      "& a": {
        textDecorationColor: "transparent",
        textDecorationThickness: "4px",
        textUnderlineOffset: "5px",
      },
      "& a::after": { content: '""', position: "absolute", inset: 0 },
    },
    date: { display: "block", marginBottom: "12px", color: tokens.color.muted, fontSize: "16px" },
    body: { marginTop: "16px", maxWidth: "56ch", color: tokens.color.muted, fontSize: "18px" },
  },
});

export const postPage = slotRecipe({
  slots: ["cover", "root", "head", "title", "meta", "foot"],
  base: {
    cover: {
      display: "block",
      height: "clamp(150px, 21vw, 300px)",
      objectFit: "cover",
    },
    root: { maxWidth: "720px", marginInline: "auto", paddingBlock: "clamp(36px, 5vw, 64px) 112px" },
    head: { marginBottom: "44px" },
    title: {
      fontSize: "clamp(38px, 5.4vw, 64px)",
      fontStretch: "78%",
      letterSpacing: "-0.03em",
      lineHeight: 0.99,
    },
    meta: { marginTop: "20px", color: tokens.color.muted, fontSize: "16px" },
    foot: { marginTop: "72px" },
  },
});
