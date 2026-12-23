import {
  assignVars,
  createTheme,
  createTokenContract,
  type ContractShape,
  type ContractValues,
  type PartialContractValues,
  type TokenContract,
} from "dx-styles";
import {
  assignVars as assignVarsInTests,
  createTheme as createThemeInTests,
} from "dx-styles/test-support";

function expectType<TValue>(value: TValue): TValue {
  return value;
}

// A contract of this copy of dx-styles.
const tokens = createTokenContract(
  { color: { background: null, text: null }, gap: null },
  { prefix: "acme" },
);

expectType<Record<string, number | string>>(assignVars(tokens, { color: { text: "red" } }));
assignVars(tokens, { gap: 8 });
assignVars(tokens, {});
expectType<string>(createTheme(tokens, { color: { background: "navy", text: "white" }, gap: 8 }));

// @ts-expect-error An unknown key.
assignVars(tokens, { gapp: 8 });
// @ts-expect-error An unknown key of a group.
assignVars(tokens, { color: { tex: "red" } });
// @ts-expect-error An unknown group.
assignVars(tokens, { colour: { text: "red" } });
// @ts-expect-error A value where the contract has a group.
assignVars(tokens, { color: "red" });
// @ts-expect-error A value that is neither a string nor a number.
assignVars(tokens, { gap: true });
// @ts-expect-error A theme gives every leaf.
createTheme(tokens, { color: { background: "navy" }, gap: 8 });
// @ts-expect-error A theme gives every group.
createTheme(tokens, { gap: 8 });
// @ts-expect-error An unknown key.
createTheme(tokens, { color: { background: "navy", text: "white" }, gap: 8, radius: 4 });

// Helpers that are generic over `TokenContract`, as 1.7.1's signatures let one write them.
export function setSome<TShape extends ContractShape>(
  contract: TokenContract<TShape>,
  values: PartialContractValues<TShape>,
): Record<string, number | string> {
  return assignVars(contract, values);
}

export function themeOf<TShape extends ContractShape>(
  contract: TokenContract<TShape>,
  values: ContractValues<TShape>,
): string {
  return createTheme(contract, values);
}

setSome(tokens, { color: { text: "red" } });
themeOf(tokens, { color: { background: "navy", text: "white" }, gap: 8 });

export function setSomeInTests<TShape extends ContractShape>(
  contract: TokenContract<TShape>,
  values: PartialContractValues<TShape>,
): Record<string, number | string> {
  return assignVarsInTests(contract, values);
}

export function themeOfInTests<TShape extends ContractShape>(
  contract: TokenContract<TShape>,
  values: ContractValues<TShape>,
): string {
  return createThemeInTests(contract, values);
}

// The parameters read from the function type are those of 1.7.1.
expectType<Parameters<typeof assignVars>[1]>({ gap: 8 });

// The functions take the shape as a type argument without a call, as in 1.7.1.
type AcmeShape = { gap: null };
for (const { assign, theme } of [
  { assign: assignVars<AcmeShape>, theme: createTheme<AcmeShape> },
  { assign: assignVarsInTests<AcmeShape>, theme: createThemeInTests<AcmeShape> },
]) {
  assign({ gap: "var(--acme-gap)" }, { gap: 8 });
  theme({ gap: "var(--acme-gap)" }, { gap: 8 });
  // @ts-expect-error An unknown key.
  assign({ gap: "var(--acme-gap)" }, { gapp: 8 });
  // @ts-expect-error A theme gives every leaf.
  theme({ gap: "var(--acme-gap)" }, {});
}
expectType<ReturnType<typeof createTheme<AcmeShape>>>("dxt_acme");
expectType<Parameters<typeof assignVars<AcmeShape>>[1]>({ gap: 8 });

// A contract typed otherwise: groups of `var()` strings, whatever type prints them.
type Reference = string & { readonly __dxCssVar?: never };
type LaterContract<TShape> = {
  readonly [TKey in keyof TShape]: [TShape[TKey]] extends [{ readonly $default: unknown }]
    ? Reference
    : [TShape[TKey]] extends [object]
      ? LaterContract<TShape[TKey]>
      : Reference;
};

declare const later: LaterContract<{
  readonly color: { readonly background: { readonly $default: "navy" }; readonly text: null };
  readonly gap: { readonly $default: "4px" };
}>;

for (const { assign, theme } of [
  { assign: assignVars, theme: createTheme },
  { assign: assignVarsInTests, theme: createThemeInTests },
]) {
  assign(later, { color: { background: "red" } });
  theme(later, { color: { background: "navy", text: "white" }, gap: 8 });
  // @ts-expect-error An unknown key.
  assign(later, { gapp: 8 });
  // @ts-expect-error An unknown group.
  assign(later, { colour: { text: "red" } });
  // @ts-expect-error A theme gives every leaf.
  theme(later, { color: { background: "navy" }, gap: 8 });
}
