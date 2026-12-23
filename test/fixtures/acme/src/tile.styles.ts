import { createTokenContract, css, emptyValue, setVar } from "dx-styles";

// `raised` switches the shadow on: the declaration is valid only while the property holds the
// empty value. `ring` is one more shadow, and empty where nothing sets it.
export const tileVars = createTokenContract(
  { raised: null, ring: { $default: emptyValue } },
  { prefix: "acme-tile" },
);

export const tile = css({
  boxShadow: `${tileVars.raised} ${tileVars.ring} 0 1px 2px rgb(1, 1, 1)`,
});
export const tileRaised = css(setVar(tileVars.raised, emptyValue));
export const tileFlat = css(setVar(tileVars.raised, "initial"));
export const tileRing = css(setVar(tileVars.ring, "0 0 0 1px rgb(2, 2, 2),"));
