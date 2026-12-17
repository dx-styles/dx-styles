import { css } from "dx-styles";

// The same declarations on two engine-specific pseudo-elements. A minifier that merges them into
// one selector list drops the rule in every engine, since each engine rejects the other's
// pseudo-element.
export const rangeThumb = css({
  "&::-webkit-slider-thumb": { color: "rgb(1, 2, 3)" },
  "&::-moz-range-thumb": { color: "rgb(1, 2, 3)" },
});
