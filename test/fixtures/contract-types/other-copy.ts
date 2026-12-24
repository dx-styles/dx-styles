// The kit has another copy of dx-styles, of another version. A line that ends
// in `// error` must fail to compile, with the text after it in the message, and
// every other line must compile.
import { flat, nested } from "acme-kit";
import {
  assignVars,
  type ContractShape,
  type ContractValues,
  createGlobalTheme,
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

createTheme(nested, { color: { bg: "red", fg: "black" }, gap: "4px" });
createTheme(nested, { color: { fg: "white" } }, { name: "acme-dark", partial: true });
createTheme(nested, { color: { bg: "red", fg: "black" }, gap: 4 }); // error
createTheme(nested, { gap: 4 }, { partial: true }); // error: Type '4' is not assignable
createTheme(nested, { color: { bgg: "red" } }, { partial: true }); // error: 'bgg' does not exist
createTheme(flat, { bg: "red", gap: 4 }); // error
createTheme(flat, { gap: 4 }, { partial: true }); // error: Type '4' is not assignable
createTheme(flat, { bgg: "red" }, { partial: true }); // error: 'bgg' does not exist
export const global: typeof nested = createGlobalTheme(".acme-dark", nested, { gap: "4px" });
createGlobalTheme(".acme-dark", nested, { gap: 4 }); // error: Type '4' is not assignable
createGlobalTheme(".acme-dark", nested, { color: { bgg: "red" } }); // error: 'bgg' does not exist
createGlobalTheme(".acme-dark", flat, { bgg: "red" }); // error: 'bgg' does not exist

// A nested contract of another copy needs a value for each leaf, one with a default as well.
createTheme(nested, { color: { bg: "red" }, gap: "4px" }); // error

// A contract without groups of another copy accepts an unknown key, and a full theme without a leaf.
assignVars(flat, { bgg: "red" });
createTheme(flat, { bg: "red" });
createTheme(flat, { bg: "red", gapp: "4px" });

export function themeOf<T extends ContractShape>(
  contract: TokenContract<T>,
  values: ContractValues<T>,
): string {
  return createTheme(contract, values);
}
themeOf(flat, { bg: "red", gap: "4px" });

export function setSome<T extends ContractShape>(
  contract: TokenContract<T>,
  some: PartialContractValues<T>,
): VarAssignments {
  return assignVars(contract, some);
}
setSome(flat, { bg: "red" });
