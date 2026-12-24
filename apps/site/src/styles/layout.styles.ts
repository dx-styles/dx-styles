import { css } from "dx-styles";

import { accent, tokens } from "../theme/contract";

/** The column that everything on a page lines up with. */
export const wrap = css({
  width: "100%",
  maxWidth: "1368px",
  marginInline: "auto",
  paddingInline: "clamp(20px, 5vw, 64px)",
});

export const band = css({
  paddingBlock: "clamp(64px, 9vw, 128px)",
});

export const heading = css({
  maxWidth: "18ch",
  fontSize: "clamp(36px, 5vw, 68px)",
  fontStretch: "78%",
  letterSpacing: "-0.025em",
  lineHeight: 0.98,
});

export const lead = css({
  maxWidth: "60ch",
  marginTop: "24px",
  color: tokens.color.muted,
  fontSize: "clamp(18px, 1.5vw, 21px)",
  lineHeight: 1.5,
});

/** Text that stays on one line. */
export const keep = css({ whiteSpace: "nowrap" });

export const textLink = css({
  color: "inherit",
  fontWeight: 600,
  textDecorationLine: "underline",
  textDecorationColor: accent.base,
  textDecorationThickness: "3px",
  textUnderlineOffset: "5px",
  "&:hover": { textDecorationThickness: "6px" },
});

export const skipLink = css({
  position: "absolute",
  insetInlineStart: "16px",
  top: "-80px",
  zIndex: 20,
  padding: "12px 16px",
  backgroundColor: tokens.color.text,
  color: tokens.color.paper,
  "&:focus": { top: "12px" },
});
