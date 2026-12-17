import { css } from "dx-styles";

// A customizable select: the element and its picker share the declarations where the engine
// supports `appearance: base-select`.
export const selectPicker = css({
  "@supports (appearance: base-select)": {
    "&, &::picker(select)": { color: "rgb(7, 8, 9)" },
  },
});
