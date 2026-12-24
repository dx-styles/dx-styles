import { slotRecipe } from "dx-styles";

import { tokens } from "../theme/contract";

export const footer = slotRecipe({
  slots: ["root", "inner", "about", "brand", "group", "title", "list", "link", "bar"],
  base: {
    root: { backgroundColor: tokens.color.black, color: "#f3f3f1" },
    inner: {
      display: "grid",
      gridTemplateColumns: "minmax(0, 2.2fr) repeat(3, minmax(0, 1fr))",
      gap: "48px 32px",
      paddingBlock: "72px 80px",
      "@media (max-width: 860px)": { gridTemplateColumns: "repeat(2, minmax(0, 1fr))" },
    },
    about: {
      maxWidth: "38ch",
      color: "#b9b9b6",
      fontSize: "16px",
      "@media (max-width: 860px)": { gridColumn: "1 / -1" },
    },
    brand: {
      display: "flex",
      alignItems: "center",
      gap: "11px",
      marginBottom: "16px",
      color: "#f3f3f1",
      fontSize: "21px",
      fontStretch: "85%",
      fontWeight: 700,
      letterSpacing: "-0.02em",
    },
    group: {},
    title: { marginBottom: "10px", fontSize: "16px", fontWeight: 600 },
    list: { fontSize: "16px" },
    link: {
      display: "inline-block",
      paddingBlock: "6px",
      color: "#b9b9b6",
      textDecoration: "none",
      "&:hover": { color: "#f3f3f1", textDecoration: "underline" },
    },
    // The colour bar that a printer reads at the edge of a sheet.
    bar: {
      display: "grid",
      gridTemplateColumns: "repeat(6, 1fr)",
      height: "28px",
      "& > :nth-child(1)": { backgroundColor: tokens.color.yellow },
      "& > :nth-child(2)": { backgroundColor: "#ff3400" },
      "& > :nth-child(3)": { backgroundColor: tokens.color.pink },
      "& > :nth-child(4)": { backgroundColor: "#2b2c8b" },
      "& > :nth-child(5)": { backgroundColor: tokens.color.blue },
      "& > :nth-child(6)": { backgroundColor: "#2b9c00" },
    },
  },
});
