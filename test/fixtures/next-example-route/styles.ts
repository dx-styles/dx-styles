import { css, recipe } from "dx-styles";

// The application's own styles, compiled by WyW inside the Next.js build.
export const appRangeThumb = css({
  "&::-webkit-slider-thumb": { color: "rgb(11, 12, 13)" },
  "&::-moz-range-thumb": { color: "rgb(11, 12, 13)" },
});

export const appSelectPicker = css({
  "@supports (appearance: base-select)": {
    "&, &::picker(select)": { color: "rgb(14, 15, 16)" },
  },
});

export const appButton = recipe({
  base: { color: "rgb(110, 110, 110)" },
  variants: {
    size: {
      sm: { color: "rgb(120, 120, 120)" },
      lg: { color: "rgb(130, 130, 130)" },
    },
    tone: {
      strong: { color: "rgb(140, 140, 140)" },
      plain: { color: "rgb(150, 150, 150)" },
    },
  },
  compoundVariants: [
    { size: "sm", tone: "strong", css: { color: "rgb(160, 160, 160)" } },
  ],
});

export const appInlineStart = css({ $rtl: true, paddingLeft: "4px" });
