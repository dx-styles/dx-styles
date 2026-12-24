import { css, slotRecipe } from "dx-styles";

import { accent, code, tokens } from "../theme/contract";

export const hero = slotRecipe({
  slots: ["root", "text", "title", "lead", "install", "actions", "primary"],
  base: {
    root: {
      display: "grid",
      gridTemplateColumns: "minmax(0, 0.82fr) minmax(0, 1fr)",
      gap: "clamp(32px, 4.5vw, 72px)",
      alignItems: "start",
      paddingBlock: "clamp(20px, 2.6vw, 40px) clamp(64px, 8vw, 104px)",
      "@media (max-width: 960px)": { gridTemplateColumns: "minmax(0, 1fr)" },
    },
    text: { paddingTop: "clamp(8px, 3.6vw, 56px)" },
    title: {
      fontSize: "clamp(50px, 7vw, 104px)",
      fontStretch: "75%",
      letterSpacing: "-0.035em",
      lineHeight: 0.96,
      "@media (max-width: 960px)": { fontSize: "clamp(50px, 14vw, 104px)" },
    },
    lead: {
      maxWidth: "44ch",
      marginTop: "28px",
      fontSize: "clamp(18px, 1.5vw, 21px)",
      lineHeight: 1.5,
    },
    actions: {
      display: "flex",
      flexWrap: "wrap",
      alignItems: "center",
      gap: "16px 28px",
      marginTop: "32px",
    },
    primary: {
      display: "inline-flex",
      alignItems: "center",
      minHeight: "54px",
      paddingInline: "26px",
      backgroundColor: accent.base,
      color: accent.on,
      fontSize: "18px",
      fontWeight: 600,
      textDecoration: "none",
      "&:hover": { backgroundColor: tokens.color.text, color: tokens.color.paper },
    },
    install: { marginTop: "36px", maxWidth: "420px" },
  },
});

export const flow = slotRecipe({
  slots: ["root", "column", "title"],
  base: {
    root: {
      display: "grid",
      gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
      gap: "40px clamp(24px, 3vw, 48px)",
      marginTop: "clamp(36px, 5vw, 64px)",
      "@media (max-width: 860px)": { gridTemplateColumns: "minmax(0, 1fr)" },
    },
    column: { display: "flex", flexDirection: "column", "& > figure": { flex: 1 } },
    title: { marginBottom: "14px", fontSize: "22px", fontStretch: "85%" },
  },
});

/** The functions of the library, each beside its code. */
export const library = slotRecipe({
  slots: ["root", "item", "text", "name", "body", "more"],
  base: {
    root: { marginTop: "clamp(36px, 5vw, 64px)", borderBottom: `3px solid ${tokens.color.text}` },
    item: {
      display: "grid",
      gridTemplateColumns: "minmax(0, 5fr) minmax(0, 7fr)",
      gap: "20px clamp(24px, 4vw, 64px)",
      paddingBlock: "24px",
      borderTop: `3px solid ${tokens.color.text}`,
      "@media (max-width: 860px)": { gridTemplateColumns: "minmax(0, 1fr)" },
    },
    text: { display: "flex", flexDirection: "column", alignItems: "start" },
    name: { fontSize: "clamp(28px, 2.8vw, 38px)", fontStretch: "78%", letterSpacing: "-0.02em" },
    body: { maxWidth: "44ch", marginBlock: "12px 20px" },
    more: { marginTop: "auto" },
  },
});

/** One feature of 2.0: the text beside its code, on the ink of its layer. */
export const feature = slotRecipe({
  slots: ["root", "text", "title", "body", "more", "code"],
  base: {
    root: {
      display: "grid",
      gridTemplateColumns: "minmax(0, 5fr) minmax(0, 7fr)",
      "@media (max-width: 860px)": { gridTemplateColumns: "minmax(0, 1fr)" },
    },
    text: {
      display: "flex",
      flexDirection: "column",
      padding: "clamp(24px, 2.6vw, 36px)",
      color: tokens.color.black,
    },
    title: { fontSize: "clamp(26px, 2.5vw, 34px)", fontStretch: "80%", letterSpacing: "-0.02em" },
    body: { marginTop: "14px", maxWidth: "46ch", "& code": { fontSize: "0.86em" } },
    more: {
      alignSelf: "start",
      marginTop: "auto",
      paddingTop: "24px",
      fontWeight: 600,
      textUnderlineOffset: "5px",
      textDecorationThickness: "2px",
      "&:hover": { textDecorationThickness: "4px" },
    },
    code: {
      display: "grid",
      alignContent: "center",
      gridTemplateColumns: "minmax(0, 1fr)",
      backgroundColor: code.background,
    },
  },
  variants: {
    ink: {
      yellow: { text: { backgroundColor: tokens.color.yellow } },
      pink: { text: { backgroundColor: tokens.color.pink } },
      blue: { text: { backgroundColor: tokens.color.blue } },
      // The key plate is black on white paper and white on black paper.
      key: { text: { backgroundColor: tokens.color.text, color: tokens.color.paper } },
    },
  },
});

export const newBand = css({ paddingBottom: "clamp(64px, 9vw, 128px)" });

export const features = css({
  display: "grid",
  gap: "clamp(20px, 2vw, 28px)",
  marginTop: "clamp(36px, 5vw, 64px)",
});

export const toolbox = slotRecipe({
  slots: ["root", "title", "body"],
  base: {
    root: {
      display: "grid",
      gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
      gap: "40px clamp(24px, 3.4vw, 56px)",
      marginTop: "clamp(48px, 6vw, 80px)",
      "@media (max-width: 860px)": { gridTemplateColumns: "repeat(2, minmax(0, 1fr))" },
      "@media (max-width: 560px)": { gridTemplateColumns: "minmax(0, 1fr)" },
    },
    title: { fontSize: "22px", fontStretch: "85%", lineHeight: 1.25 },
    body: { marginTop: "8px", color: tokens.color.muted },
  },
});

export const start = slotRecipe({
  slots: ["root", "steps", "step", "title", "body", "hosts", "actions"],
  base: {
    root: { backgroundColor: tokens.color.yellow, color: tokens.color.black },
    steps: {
      display: "grid",
      gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
      gap: "32px clamp(20px, 2vw, 28px)",
      marginTop: "clamp(36px, 5vw, 64px)",
      padding: 0,
      listStyle: "none",
      "@media (max-width: 1080px)": { gridTemplateColumns: "minmax(0, 1fr)" },
    },
    step: {
      display: "flex",
      flexDirection: "column",
      "& > figure": { flex: 1, color: tokens.color.text },
    },
    title: { marginBottom: "14px", fontSize: "22px", fontStretch: "85%" },
    body: { maxWidth: "66ch", marginTop: "36px" },
    hosts: { fontWeight: 600 },
    actions: {
      display: "flex",
      flexWrap: "wrap",
      gap: "12px 32px",
      marginTop: "24px",
      "& > a": { display: "flex", alignItems: "center", minHeight: "44px" },
    },
  },
});

export const darkLink = css({
  color: tokens.color.black,
  fontWeight: 600,
  textDecorationThickness: "2px",
  textUnderlineOffset: "5px",
  "&:hover": { textDecorationThickness: "4px" },
});

export const news = css({
  display: "flex",
  flexWrap: "wrap",
  alignItems: "baseline",
  justifyContent: "space-between",
  gap: "12px 32px",
});
