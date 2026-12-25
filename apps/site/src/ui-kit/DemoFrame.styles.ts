import { slotRecipe } from "dx-styles";

import { code, tokens } from "../theme/contract";

export const demoFrame = slotRecipe({
  slots: [
    "root",
    "intro",
    "frame",
    "controls",
    "legend",
    "label",
    "labelCode",
    "input",
    "output",
    "sheets",
    "caption",
    "ink",
    "sheet",
    "sheetCode",
    "added",
    "removed",
  ],
  base: {
    root: {
      marginBlock: "36px",
      visibility: "hidden",
      "&[data-result]": { visibility: "visible" },
      // The text goes on as if nothing were between its parts.
      "@media (scripting: none)": { display: "none", "& + *": { marginTop: "20px" } },
    },
    frame: {
      display: "grid",
      gap: "24px",
      padding: "24px",
      border: `3px solid ${tokens.color.text}`,
      "@media (max-width: 720px)": { padding: "16px" },
    },
    intro: { marginBottom: "20px" },
    controls: { margin: 0, padding: 0, border: 0 },
    legend: { marginBottom: "6px", padding: 0, fontWeight: 650 },
    label: {
      display: "flex",
      alignItems: "center",
      gap: "10px",
      minHeight: "44px",
      paddingBlock: "4px",
      lineHeight: 1.35,
      cursor: "pointer",
    },
    labelCode: { fontSize: "12.5px", overflowWrap: "anywhere" },
    input: {
      flex: "none",
      width: "20px",
      height: "20px",
      margin: 0,
      accentColor: tokens.color.text,
      cursor: "pointer",
    },
    // Room for two lines, so that the code below stays in place.
    output: { display: "block", minHeight: "3em", fontWeight: 550, lineHeight: 1.5 },
    sheets: {
      display: "grid",
      gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 250px), 1fr))",
      gap: "16px",
    },
    caption: {
      display: "flex",
      alignItems: "center",
      gap: "8px",
      marginBottom: "6px",
      fontSize: "15px",
    },
    ink: { flex: "none", width: "14px", height: "14px" },
    sheet: {
      overflowX: "auto",
      padding: "14px 12px",
      backgroundColor: code.background,
      fontSize: "11.5px",
      lineHeight: 1.75,
      "& del": { textDecorationThickness: "2px", opacity: 0.65 },
    },
    sheetCode: { display: "block", width: "max-content", minWidth: "100%" },
    added: {
      display: "inline-block",
      minWidth: "100%",
      backgroundColor: "light-dark(#d9f2d0, #1d3d14)",
    },
    removed: {
      display: "inline-block",
      minWidth: "100%",
      backgroundColor: "light-dark(#ffdcd4, #4a1c10)",
    },
  },
  variants: {
    // The sentence before an example goes on from the text.
    intro: { true: { root: { marginBlock: "20px 36px" } } },
    picture: {
      true: {
        frame: {
          gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
          "@media (max-width: 720px)": { gridTemplateColumns: "minmax(0, 1fr)" },
        },
        output: { gridColumn: "1 / -1" },
        sheets: { gridColumn: "1 / -1" },
      },
    },
  },
});
