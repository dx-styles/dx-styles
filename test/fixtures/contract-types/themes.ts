// Themes over the contracts of one copy of dx-styles. A line that ends in
// `// error` must fail to compile, with the text after it in the message, and
// every other line must compile.
import {
  assignVars,
  type ContractShape,
  type ContractValues,
  createGlobalTheme,
  createTheme,
  createTokenContract,
  type CssVar,
  type GlobalThemeOptions,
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
createTheme(flat, { weight: 600 }, { partial: true }); // error: Type '600' is not assignable
createTheme(nested, { color: { bg: "red" }, font: { weight: "600" } });
createTheme(nested, { color: { bg: "red" }, font: { weight: 600 } }); // error
createTheme(nested, { font: { weight: 600 } }, { partial: true }); // error
createTheme({ bg: "var(--acme-bg)" }, { bg: "red" }, { name: "acme-dark" });
declare const numbers: { bg: string; gap: string; weight: number };
createTheme(flat, numbers); // error

// Every leaf without a default, or some with `partial: true`.
createTheme(flat, { bg: "red" }); // error: Property 'weight' is missing
createTheme(flat, { bg: "red" }, { name: "acme-dark" }); // error
createTheme(flat, { bg: "red" }, { partial: true });
createTheme(flat, {}, { extra: { colorScheme: "dark" }, name: "acme-dark", partial: true });
createTheme(nested, { color: { fg: "white" } }, { partial: true });
createTheme(nested.color, { bg: "red" }, { partial: true });
createTheme(nested, { color: { fgg: "white" } }, { partial: true }); // error: 'fgg' does not exist
createTheme(nested, { colour: { fg: "white" } }, { partial: true }); // error
createTheme(nested, { color: "white" }, { partial: true }); // error

// Values typed for another contract do not say which leaves this one needs.
declare const otherValues: ThemeValuesOf<TokenContract<{ readonly bg: null }>>;
declare const otherFlatValues: ContractValues<{ readonly bg: null }>;
declare const otherNestedValues: ContractValues<{ readonly color: { readonly bg: null } }>;
createTheme(flat, otherValues); // error: Property 'weight' is missing
createTheme(flat, otherFlatValues); // error: Property 'weight' is missing
createTheme(flat, otherFlatValues, { name: "acme-dark" }); // error
createTheme(flat, otherValues, { partial: true });
createTheme(nested, otherNestedValues); // error
createTheme(nested, otherNestedValues, { name: "acme-dark" }); // error
export const weightOfWhole: CssVar = createGlobalTheme(":root", flat, otherValues).weight;

// Options.
createTheme(flat, { bg: "red", weight: "600" }, {});
createTheme(flat, { bg: "red", weight: "600" }, { name: "acme-dark", sublayer: "contrast" });
createTheme(flat, { bg: "red" }, { nam: "acme-dark", partial: true }); // error: 'nam' does not exist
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
createTheme(flat, {}, { ...partial, extra: { "&:hover": { color: "red" } } }); // error: '"&:hover"' does not exist
createTheme(flat, {}, { ...partial, extra: { $rtl: true } }); // error
createTheme(flat, {}, { ...partial, extra: { "@layer acme": { color: "red" } } }); // error
createTheme(flat, {}, { ...partial, extra: { "@starting-style": { color: "red" } } }); // error
createTheme(flat, {}, { ...partial, extra: { "@MEDIA print": { color: "red" } } }); // error
createTheme(flat, {}, { ...partial, extra: { "@media(print)": { color: "red" } } }); // error
createTheme(flat, {}, { ...partial, extra: { "line-height": 1.5 } }); // error
createTheme(flat, {}, { ...partial, extra: { "@media print": { "&:hover": { color: "red" } } } }); // error
createTheme(flat, {}, { ...partial, extra: { "@media print": "red" } }); // error
createTheme(flat, {}, { ...partial, extra: { "--acme-own": true } }); // error
createTheme(flat, {}, { ...partial, extra: { color: ["red"] } }); // error
createTheme(flat, {}, { ...partial, extra: { colorSchem: "dark" } }); // error: 'colorSchem' does not exist
export const properties: ThemeProperties = { colorScheme: "dark" };
export const atRules: ThemeAtRules = { "@media print": properties };
export const extra: ThemeExtra = { ...properties, ...atRules };

// `partial: true` in a constant is a boolean.
const widenedOptions = { name: "acme-dark", partial: true };
createTheme(flat, { bg: "red" }, widenedOptions); // error: Type 'boolean' is not assignable to type 'true'
createTheme(flat, { bg: "red" }, { name: "acme-dark", partial: true } satisfies ThemeOptions);
const checkedOptions = { name: "acme-dark", partial: true } satisfies ThemeOptions;
createTheme(flat, { bg: "red" }, checkedOptions);

// Type arguments without a call, as in 1.x.
export const themeOfShape = createTheme<typeof shape>;
export const themeValues: Parameters<typeof createTheme<typeof shape>>[1] = {
  bg: "red",
  weight: "600",
};

// `Parameters` reads the last form, which takes no options, as in 1.x.
export const lastForm: Parameters<typeof createTheme>["length"] = 2;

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
themeOfContract(nested, { color: { bg: "red", fg: "white" }, font: { weight: "600" } });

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

// Global themes: some leaves, the options `sublayer` and `extra`, and the type of the contract.
export const defaults: typeof nested = createGlobalTheme(":root", nested, { color: { bg: "red" } });
export const bgOfDefaults: typeof nested.color.bg = createGlobalTheme(":root", nested, {}).color.bg;
createGlobalTheme('[data-theme="dark"]', defaults, {}, {
  extra: { "@media print": assignVars(flat, { gap: 1 }), colorScheme: "dark" },
  sublayer: "themes",
});
createGlobalTheme(":root", nested.color, { bg: "red" }, {} satisfies GlobalThemeOptions);
const plain = { bg: "var(--acme-bg)" };
createGlobalTheme(":root", plain, { bg: 0 }).bg satisfies string;
createGlobalTheme(":root", flat, palette);
createGlobalTheme(":root", flat, { weight: 600 }); // error: Type '600' is not assignable
createGlobalTheme(":root", nested, { color: { fgg: "white" } }); // error: 'fgg' does not exist
createGlobalTheme(":root", nested, { color: "white" }); // error
createGlobalTheme(":root", flat, {}, { name: "acme-dark" }); // error: 'name' does not exist
createGlobalTheme(":root", flat, {}, { partial: true }); // error: 'partial' does not exist
createGlobalTheme(":root", flat, {}, { extra: { "&:hover": { color: "red" } } }); // error
createGlobalTheme(5, flat, { bg: "red" }); // error
createGlobalTheme(":root", nested.color.bg, {}); // error
createGlobalTheme(":root", { a: 1 }, {}); // error
createGlobalTheme(":root", flat); // error

// It asks for no leaf. `satisfies` does, one with a default as well.
createGlobalTheme(":root", flat, { bg: "red", gap: 0, weight: "600" } satisfies ThemeValuesOf<typeof flat>);
createGlobalTheme(":root", flat, { bg: "red", weight: "600" } satisfies ThemeValuesOf<typeof flat>); // error: Property 'gap' is missing
export function defaultsOf<T extends ContractShape>(
  contract: TokenContract<T>,
  values: PartialThemeValuesOf<TokenContract<T>>,
): TokenContract<T> {
  return createGlobalTheme(":root", contract, values);
}
