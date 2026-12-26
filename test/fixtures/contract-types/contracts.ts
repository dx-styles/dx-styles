// One copy of dx-styles. A line that ends in `// error` must fail to compile,
// with the named code where there is one, and every other line must compile.
import {
  type AnyPart,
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
  type Stability,
  type TokenContract,
  type VarAssignments,
  varName,
} from "dx-styles";
import type * as testSupport from "dx-styles/test-support";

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


// Labels. A part handle keeps the literal types that its library publishes.
declare const root: {
  readonly block: "acme-toolbar";
  readonly className: "acme-toolbar";
  readonly is: { readonly vertical: "&[data-vertical]" };
  readonly key: "root";
  readonly kind: "dx-styles/part";
  readonly not: { readonly vertical: "&:not([data-vertical])" };
  readonly selector: ".acme-toolbar";
  readonly version: 1;
  readonly when: { readonly vertical: ".acme-toolbar[data-vertical]" };
};
export const anyPart: AnyPart = root;
const stability: Stability = "experimental";
export const labelled = createTokenContract(
  {
    bg: { $category: "Surface", $declaredOn: [root, "themes"], $deprecated: true },
    fg: { $deprecated: "Use bg.", $description: "The text.", $stability: stability },
    gap: { $declaredOn: [] },
  },
  {
    category: "Palette",
    declaredOn: [root, "themes"],
    deprecated: "Use the palette of the kit.",
    internal: true,
    prefix: "acme",
    stability: "stable",
  },
);
export const labelledLeaf: CssVar = labelled.bg;
createTokenContract({ gap: { $stability: true } }, { prefix: "acme" }); // error
createTokenContract({ gap: { $deprecated: false } }, { prefix: "acme" }); // error
createTokenContract({ gap: { $declaredOn: ["root"] } }, { prefix: "acme" }); // error
createTokenContract({ gap: null }, { prefix: "acme", stability: "beta" }); // error
createTokenContract({ gap: null }, { declaredOn: "themes", prefix: "acme" }); // error
createTokenContract({ gap: null }, { kind: "private", prefix: "acme" }); // error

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
// A contract with groups goes where any contract goes, also from a helper over its shape.
export const anyNestedShape: TokenContract<ContractShape> = nested;
export const passOn = <T extends ContractShape>(contract: TokenContract<T>): TokenContract<ContractShape> =>
  contract;
// A leaf may be an object, so a walk that takes every object for a group does not compile.
export const countStrings = (shape: ContractShape): number =>
  Object.values(shape)
    .map((leaf) => (leaf === null || typeof leaf === "string" ? 1 : countStrings(leaf))) // error TS2345
    .reduce((sum, count) => sum + count, 0);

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
// Type arguments without a call, as in 1.x.
const flatShape = { bg: null, gap: { $default: "4px" } } as const;
export const assignShape = assignVars<typeof flatShape>;
export const someValues: Parameters<typeof assignVars<typeof flatShape>>[1] = { bg: "red" };

// The replacement for tests exports the types that a contract names.
export const testShape: testSupport.ContractShape = { bg: null };
export const testContract: testSupport.TokenContract<{ bg: null }> = { bg: "var(--acme-bg)" };
export const testValues: testSupport.ContractValues<{ bg: null }> = { bg: "red" };
export const testPartial: testSupport.PartialContractValues<{ bg: null }> = {};

// References.
const handle: CssVar = createVar();
export const name: `--${string}` = varName(handle);
declare const anyString: string;
let inferredName = varName(handle);
inferredName = anyString; // error TS2322
let widerName: string = varName(handle);
widerName = anyString;
export const lastNames = [inferredName, widerName];
[varName(handle)].includes(anyString); // error TS2345
const names: string[] = [varName(handle)];
names.includes(anyString);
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
