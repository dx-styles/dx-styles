import { css } from "dx-styles";

// `$rtl` writes the side as `padding-inline-start`.
export const inlineStart = css({ $rtl: true, paddingLeft: "4px" });

// A key that the author wrote for right-to-left.
export const rightToLeft = css({
  $noflip: true,
  paddingLeft: "4px",
  "&:dir(rtl)": { paddingLeft: 0, paddingRight: "4px" },
});

// `:dir()` inside other selectors, written as keys.
export const hostDirection = css({
  $noflip: true,
  paddingLeft: "4px",
  ":host(:dir(rtl)) &": { paddingLeft: 0, paddingRight: "4px" },
});

export const hostContextDirection = css({
  $noflip: true,
  paddingLeft: "4px",
  ":host-context(:dir(rtl)) &": { paddingLeft: 0, paddingRight: "4px" },
});

export const slottedDirection = css({
  $noflip: true,
  "& ::slotted(:dir(rtl))": { paddingLeft: 0, paddingRight: "4px" },
});

export const nthChildDirection = css({
  $noflip: true,
  paddingLeft: "4px",
  "&:nth-child(n of :dir(rtl))": { paddingLeft: 0, paddingRight: "4px" },
});
