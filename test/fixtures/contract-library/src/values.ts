import {
  assignVars,
  type ContractShape,
  createGlobalTheme,
  createTheme,
  createVar,
  emptyValue,
  fallbackVar,
  type PartialContractValues,
  setVar,
  type TokenContract,
} from "dx-styles";

import { tokens, toolbarVars } from "./tokens.js";

export const ring = createVar();
export const ringColor = fallbackVar(ring, tokens.color.primary);
export const emptyRing = setVar(ring, emptyValue);
export const compactToolbar = assignVars(toolbarVars, { gap: "2px" });
export const theme = createTheme(tokens, { color: { bg: "white", fg: "black" } });
export const dark = createTheme(tokens, { color: { bg: "black" } }, { name: "acme-dark", partial: true });
export const defaults: typeof tokens = createGlobalTheme(":root", tokens, { color: { bg: "white" } });

export function setSome<T extends ContractShape>(
  contract: TokenContract<T>,
  values: PartialContractValues<T>,
) {
  return assignVars(contract, values);
}
