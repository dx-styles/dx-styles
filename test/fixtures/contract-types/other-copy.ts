// The kit has another copy of dx-styles, of another version. A line that ends
// in `// error` must fail to compile, and every other line must compile.
import { flat, nested } from "acme-kit";
import {
  assignVars,
  type ContractShape,
  createTheme,
  css,
  type CssVar,
  fallbackVar,
  type PartialContractValues,
  setVar,
  type TokenContract,
  type VarAssignments,
} from "dx-styles";

export const bg: CssVar = nested.color.bg;
css({ color: fallbackVar(nested.color.bg, "red") });

export const assignments: VarAssignments = assignVars(nested, { color: { bg: "red" }, gap: 4 });
assignVars(nested, { color: { bgg: "red" } }); // error
assignVars(nested, { colour: { bg: "red" } }); // error
assignVars(flat, { bg: "red" });
setVar(flat.bg, "red");
createTheme(flat, { bg: "red", gap: "4px" });

// A contract without groups of another copy accepts an unknown key, and a theme without a leaf.
assignVars(flat, { bgg: "red" });
createTheme(flat, { bg: "red" });

// createTheme() is typed from the shape only, which it cannot infer from a nested contract of another copy.
createTheme(nested, { color: { bg: "red", fg: "black" }, gap: "4px" }); // error

export function setSome<T extends ContractShape>(
  contract: TokenContract<T>,
  some: PartialContractValues<T>,
): VarAssignments {
  return assignVars(contract, some);
}
setSome(flat, { bg: "red" });
