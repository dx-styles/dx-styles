// Themes over the contracts of one copy of dx-styles. A line that ends in
// `// error` must fail to compile, and every other line must compile.
import {
  assignVars,
  type ContractShape,
  type ContractValues,
  createTheme,
  createTokenContract,
  type PartialContractValues,
  type PartialThemeValuesOf,
  type PartialValuesOf,
  setVar,
  type ThemeAtRules,
  type ThemeExtra,
  type ThemeOptions,
  type ThemeProperties,
  type ThemeValuesOf,
  type TokenContract,
} from "dx-styles";

const shape = { bg: null, gap: { $default: "4px" }, weight: null } as const;
const flat = createTokenContract(shape, { prefix: "acme" });
const nested = createTokenContract(
  { color: { bg: null, fg: { $default: "black" } }, font: { weight: null } },
  { prefix: "acme" },
);

// Values: a string or 0 for each leaf. A number is an error in every form.
createTheme(flat, { bg: "red", gap: 0, weight: "600" });
createTheme(flat, { bg: "red", weight: "600" });
createTheme(flat, { bg: "red", gap: "8px", weight: 600 }); // error
createTheme(flat, { bg: "red", weight: 600 }); // error
createTheme(flat, { weight: 600 }, { partial: true }); // error
createTheme(nested, { color: { bg: "red" }, font: { weight: "600" } });
createTheme(nested, { color: { bg: "red" }, font: { weight: 600 } }); // error
createTheme(nested, { font: { weight: 600 } }, { partial: true }); // error
createTheme({ bg: "var(--acme-bg)" }, { bg: "red" }, { name: "acme-dark" });
declare const numbers: { bg: string; gap: string; weight: number };
createTheme(flat, numbers); // error

// Every leaf without a default, or some with `partial: true`.
createTheme(flat, { bg: "red" }); // error
createTheme(flat, { bg: "red" }, { name: "acme-dark" }); // error
createTheme(flat, { bg: "red" }, { partial: true });
createTheme(flat, {}, { extra: { colorScheme: "dark" }, name: "acme-dark", partial: true });
createTheme(nested, { color: { fg: "white" } }, { partial: true });
createTheme(nested.color, { bg: "red" }, { partial: true });
createTheme(nested, { color: { fgg: "white" } }, { partial: true }); // error
createTheme(nested, { colour: { fg: "white" } }, { partial: true }); // error
createTheme(nested, { color: "white" }, { partial: true }); // error

// Options.
createTheme(flat, { bg: "red", weight: "600" }, {});
createTheme(flat, { bg: "red", weight: "600" }, { name: "acme-dark", sublayer: "contrast" });
createTheme(flat, { bg: "red" }, { nam: "acme-dark", partial: true }); // error
createTheme(flat, { bg: "red", weight: "600" }, { stability: "stable" }); // error
createTheme(flat, { bg: "red", weight: "600" }, { partial: false }); // error
createTheme(flat, { bg: "red", weight: "600" }, "acme-dark"); // error
createTheme(flat, { bg: "red", weight: "600" }, null); // error

// Extra declarations: numbers stay, since the results of assignVars() and setVar() hold them.
const partial = { partial: true } as const;
declare const isDark: boolean;
createTheme(flat, {}, {
  ...partial,
  extra: {
    "--acme-own": "1px",
    "@media (prefers-contrast: more)": assignVars(flat, { gap: 1 }),
    "@supports (color: red)": {
      "@media print": { "@container card (width > 1px)": { "--acme-own": 0, colorScheme: "dark" } },
    },
    ...setVar(flat.weight, 600),
    colorScheme: isDark && "dark",
    opacity: isDark ? 0.5 : undefined,
    width: 8,
  },
});
createTheme(flat, {}, { ...partial, extra: assignVars(nested, { color: { bg: "red" } }) });
// The type that assignVars() has in 1.x.
declare const assigned1x: Record<string, number | string>;
createTheme(flat, {}, { ...partial, extra: { ...assigned1x, colorScheme: "dark" } });
createTheme(flat, {}, { ...partial, extra: assigned1x }); // error
createTheme(flat, {}, { ...partial, extra: { "@media print": assigned1x } }); // error
createTheme(flat, {}, { ...partial, extra: { "&:hover": { color: "red" } } }); // error
createTheme(flat, {}, { ...partial, extra: { $rtl: true } }); // error
createTheme(flat, {}, { ...partial, extra: { "@layer acme": { color: "red" } } }); // error
createTheme(flat, {}, { ...partial, extra: { "@starting-style": { color: "red" } } }); // error
createTheme(flat, {}, { ...partial, extra: { "@MEDIA print": { color: "red" } } }); // error
createTheme(flat, {}, { ...partial, extra: { "@media print": { "&:hover": { color: "red" } } } }); // error
createTheme(flat, {}, { ...partial, extra: { "@media print": "red" } }); // error
createTheme(flat, {}, { ...partial, extra: { "--acme-own": true } }); // error
createTheme(flat, {}, { ...partial, extra: { color: ["red"] } }); // error
createTheme(flat, {}, { ...partial, extra: { colorSchem: "dark" } }); // error
export const properties: ThemeProperties = { colorScheme: "dark" };
export const atRules: ThemeAtRules = { "@media print": properties };
export const extra: ThemeExtra = { ...properties, ...atRules };

// Helpers. One that is typed as in 1.7.1 passes a full theme on, and its own options without `partial`.
export function themeOf<T extends ContractShape>(
  contract: TokenContract<T>,
  values: ContractValues<T>,
  options?: Omit<ThemeOptions, "partial">,
): string {
  return createTheme(contract, values, options);
}
themeOf(nested, { color: { bg: "red" }, font: { weight: "600" } }, { name: "acme-dark" });
export function partialThemeOf<T extends ContractShape>(
  contract: TokenContract<T>,
  values: PartialThemeValuesOf<TokenContract<T>>,
): string {
  return createTheme(contract, values, { partial: true });
}
partialThemeOf(nested, { font: { weight: "600" } });
export function themeOfContract<const C extends TokenContract<ContractShape>>(
  contract: C,
  values: ThemeValuesOf<C>,
  options?: ThemeOptions,
): string {
  return createTheme(contract, values, options);
}
themeOfContract(flat, { bg: "red", gap: "8px", weight: "600" });

// Options typed `ThemeOptions` may hold `partial: true`, which the form of 1.7.1 does not take: a helper
// over the shape and a theme without a default leaf need `Omit<ThemeOptions, "partial">`.
declare const options: ThemeOptions;
declare const fullOptions: Omit<ThemeOptions, "partial">;
export function themeWith<T extends ContractShape>(
  contract: TokenContract<T>,
  values: ContractValues<T>,
): string {
  return createTheme(contract, values, options); // error
}
createTheme(flat, { bg: "red", gap: "8px", weight: "600" }, options);
createTheme(flat, { bg: "red", weight: "600" }, options); // error
createTheme(flat, { bg: "red", weight: "600" }, fullOptions);

// Values in a constant. A constant 0 is a number: write "0", or `as const`.
const strings: ContractValues<typeof shape> = { bg: "red", weight: "600" };
createTheme(flat, strings);
const widened = { bg: "red", gap: 0, weight: "600" };
createTheme(flat, widened); // error
createTheme(flat, { bg: "red", gap: 0, weight: "600" } as const);
export const runTimeValues: ContractValues<typeof shape> = { bg: "red", weight: 600 }; // error
const mixed: PartialContractValues<typeof shape> = { weight: 600 };
assignVars(flat, mixed);
createTheme(flat, mixed, { partial: true }); // error
const assigned: PartialValuesOf<typeof flat> = { bg: "red" };
createTheme(flat, assigned, { partial: true }); // error
const palette: PartialThemeValuesOf<typeof flat> = { bg: "red" };
createTheme(flat, palette, { partial: true });
assignVars(flat, palette);
