import { createTokenContract, css, emptyValue, recipe, setVar } from "dx-styles";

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

export const appPadded = css({
  $rtl: true,
  padding: "8px",
  paddingLeft: "32px",
  paddingTop: "12px",
});

export const appRightToLeft = css({
  $noflip: true,
  "&:dir(rtl)": { paddingRight: "4px" },
});

// The application's own toggle, as the kit's `tile.styles.ts` has one.
const appTileVars = createTokenContract(
  { raised: null, ring: { $default: emptyValue } },
  { prefix: "acme-app-tile" },
);

export const appTile = css({
  boxShadow: `${appTileVars.raised} ${appTileVars.ring} 0 1px 2px rgb(1, 1, 1)`,
});
export const appTileRaised = css(setVar(appTileVars.raised, emptyValue));
export const appTileFlat = css(setVar(appTileVars.raised, "initial"));
export const appTileRing = css(setVar(appTileVars.ring, "0 0 0 1px rgb(2, 2, 2),"));
