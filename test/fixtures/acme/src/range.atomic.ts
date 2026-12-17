import { css } from "dx-styles";

// The builds compile this module with `output: "atomic"`: one atom per pseudo-element.
export const atomicRangeThumb = css({
  "&::-webkit-slider-thumb": { color: "rgb(4, 5, 6)" },
  "&::-moz-range-thumb": { color: "rgb(4, 5, 6)" },
});
