// The result of assignVars() and setVar() as Vue's `style`.
import { assignVars, createTokenContract, setVar } from "dx-styles";
import { h, type StyleValue } from "vue";

const tokens = createTokenContract({ color: { bg: null }, gap: null }, { prefix: "acme" });
const assignments = assignVars(tokens, { color: { bg: "red" }, gap: 8 });

export const style: StyleValue = assignments;
export const list: StyleValue = [assignments, setVar(tokens.gap, 8), { color: "red" }];
export const nodes = [
  h("div", { style: assignments }),
  h("div", { style: { ...assignVars(tokens, { gap: 8 }), color: "red" } }),
];
