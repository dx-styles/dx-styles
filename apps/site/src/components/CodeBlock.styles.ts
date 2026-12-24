import { css, slotRecipe } from "dx-styles";

import { code, tokens } from "../theme/contract";

/** The box of a code sample, also of one that comes from Markdown. */
export const codeSurface = css({
  overflowX: "auto",
  padding: "20px 22px 22px",
  backgroundColor: code.background,
  color: code.foreground,
  fontSize: "13px",
  lineHeight: 1.75,
  tabSize: 2,
  "@media (max-width: 600px)": { padding: "16px", fontSize: "12.5px" },
});

export const codeBlock = slotRecipe({
  slots: ["root", "caption", "body"],
  base: {
    root: { display: "flex", flexDirection: "column" },
    caption: {
      padding: "11px 22px",
      borderBottom: `1px solid ${tokens.color.rule}`,
      backgroundColor: code.background,
      color: tokens.color.muted,
      fontFamily: tokens.font.mono,
      fontSize: "12.5px",
      fontStretch: "85%",
      "@media (max-width: 600px)": { paddingInline: "16px" },
    },
    body: {
      flex: "1",
      display: "grid",
      "& pre": { margin: 0 },
    },
  },
});
