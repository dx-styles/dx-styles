// One copy of dx-styles. A line that ends in `// error` must fail to compile,
// with the named code where there is one, and every other line must compile.
import {
  assignVars,
  type ContractShape,
  type ContractValues,
  createTheme,
  createTokenContract,
  createVar,
  css,
  type CssVar,
  emptyValue,
  fallbackVar,
  parseVarRef,
  type PartialContractValues,
  type PartialValuesOf,
  setVar,
  type TokenContract,
  type VarAssignments,
  varName,
} from "dx-styles";

const flat = createTokenContract({ bg: null, gap: { $default: "4px" } }, { prefix: "acme" });
const nested = createTokenContract(
  {
    "": null,
    color: { bg: null, fg: { $default: flat.bg, $name: "fg" } },
    empty: {},
    size: { $default: 0 },
  },
  { case: "kebab", naming: "hash", prefix: "acme" },
);

// Reads.
export const bg: CssVar = nested.color.bg;
export const fg: CssVar = nested.color.fg;
export const misspelled = nested.color.fgg; // error
nested.color.bg = "red"; // error TS2540

// Shapes.
export const numberDefault = createTokenContract({ gap: { $default: 4 } }, { prefix: "acme" }); // error
export const numberLeaf = createTokenContract({ gap: 4 }, { prefix: "acme" }); // error
export const wrongCase = createTokenContract({ gap: null }, { case: "camel", prefix: "acme" }); // error
export const unknownOption = createTokenContract({ gap: null }, { catgory: "x", prefix: "acme" }); // error
export const anyShape: TokenContract<ContractShape> = flat;
export const leafOfAnyShape: CssVar = anyShape.bg;

// Theme values: a leaf with a default may be left out.
createTheme(flat, { bg: "red" });
createTheme(flat, { bg: "red", gap: "8px" });
createTheme(flat, { gap: "8px" }); // error
createTheme(flat, { bg: "red", gpa: "8px" }); // error
createTheme(nested, { "": "x", color: { bg: "red" }, empty: {} });
createTheme(nested, { "": "x", color: {}, empty: {} }); // error
const values: ContractValues<{ bg: null; gap: { $default: "4px" } }> = { bg: "red" };
createTheme(flat, values);

// Run-time assignments.
export const assignments: VarAssignments = assignVars(nested, { color: { bg: 8, fg: "red" }, size: 8 });
assignVars(nested, {});
assignVars(nested, { color: { bgg: "red" } }); // error
assignVars(nested, { colour: { bg: "red" } }); // error
assignVars(nested, { color: "red" }); // error
assignVars(flat, { bgg: "red" }); // error
assignVars({ a: "var(--a)" }, { a: "red" });
export function setSome<T extends ContractShape>(
  contract: TokenContract<T>,
  some: PartialContractValues<T>,
): VarAssignments {
  return assignVars(contract, some);
}
setSome(nested, { color: { bg: "red" } });
const partial: PartialValuesOf<typeof nested> = { color: { bg: "red" } };
assignVars(nested, partial);

// References.
const handle: CssVar = createVar();
export const name: `--${string}` = varName(handle);
export const chain: CssVar = fallbackVar(handle, nested.color.bg, "4px");
fallbackVar(handle, 0);
fallbackVar(handle, emptyValue);
fallbackVar(handle, 4); // error
setVar("var(--acme-gap)", emptyValue);
export const parsed: { fallback?: string; name: `--${string}` } | null = parseVarRef("var(--a)");

// The result of assignVars() and setVar().
css(setVar(handle, "red"), assignVars(flat, { bg: "red" }));
css({ ...assignVars(flat, { bg: "red" }), color: "red" });
export const wide: Record<string, number | string> = assignVars(flat, { bg: "red" });
export const more = { ...setVar(handle, 1), color: "red" };
assignVars(flat, {})["--x"] = 1;
assignVars(flat, {}).foo; // error TS2339
assignVars(flat, {}).foo = 1; // error TS2339
declare const key: string;
setVar(handle, 1)[key]; // error TS7053
