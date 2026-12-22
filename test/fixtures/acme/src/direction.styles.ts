import { css } from "dx-styles";

// `$rtl` mirrors the physical sides: the extractor emits an override in the
// element's own selector, `.x:dir(rtl)`.
export const inlineStart = css({ $rtl: true, paddingLeft: "4px" });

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
