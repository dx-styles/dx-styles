// Under `exactOptionalPropertyTypes`: a component passes its optional props on, and each may be
// `undefined`, which chooses the default of an axis and gives a leaf no value. A line that ends in
// `// error` must fail to compile, and every other line must compile.
import {
  assignVars,
  createGlobalTheme,
  createTheme,
  createTokenContract,
  type PartialContractValues,
  type PartialThemeValuesOf,
  type PartialValuesOf,
  recipe,
  type RecipeVariantProps,
  slotRecipe,
  splitRecipeProps,
  splitSlotRecipeProps,
  variantAttributes,
} from "dx-styles";

// The option is on.
export const control: { gap?: string } = { gap: undefined }; // error

const tokens = createTokenContract(
  { bg: null, gap: { $default: "4px" }, color: { fg: null } },
  { prefix: "acme" },
);
const button = recipe({
  variants: { size: { sm: { gap: 1 }, lg: {} }, fullWidth: { true: { width: "100%" } } },
  defaultVariants: { size: "sm" },
});
const card = slotRecipe({
  slots: ["root"],
  variants: { size: { sm: { root: { gap: 1 } }, lg: {} }, fullWidth: { true: {} } },
});

interface Props {
  bg?: string;
  fg?: string | undefined;
  fullWidth?: boolean;
  id?: string | undefined;
  size?: "lg" | "sm" | undefined;
}

export function render({ bg, fg, fullWidth, size }: Props) {
  const selection: RecipeVariantProps<typeof button> = { fullWidth, size };
  button({ fullWidth, size: "md" }); // error

  return [
    button(selection),
    button({ fullWidth, size }),
    card({ fullWidth, size }).root,
    variantAttributes(button, { fullWidth, size }),
    assignVars(tokens, { bg, color: { fg } }),
    assignVars(tokens, { color: bg === undefined ? undefined : { fg: bg } }),
    // A contract that is written by hand.
    assignVars({ bg: "var(--acme-bg)", color: { fg: "var(--acme-fg)" } }, { bg, color: { fg } }),
  ];
}

export const split = (props: Props) => [
  splitRecipeProps(button, props).variantProps.size,
  splitSlotRecipeProps(card, props).otherProps.id,
];

// `RecipeVariantProps` and `variantProps` hold `undefined` too: the forms that the migration guide
// gives for them.
type Size = RecipeVariantProps<typeof button>["size"];
export const icons: Record<NonNullable<Size>, string> = { sm: "a", lg: "b" };
export const forwarded = (props: Props): { size?: "lg" | "sm" | undefined } => ({
  ...splitRecipeProps(button, props).variantProps,
});

// The values of a theme, where a leaf may be left out.
declare const brand: Props;
const { bg, fg } = brand;
const palette: PartialThemeValuesOf<typeof tokens> = { bg, color: { fg } };
export const partial = createTheme(tokens, palette, { partial: true });
createGlobalTheme(":root", tokens, { bg, color: undefined });
createTheme(tokens, { bg: "red", color: { fg: "blue" }, gap: bg });
createTheme(tokens, { bg, color: { fg: "blue" } }); // error

// The two types of the values of `assignVars()`. In a call either overload would do.
export const values: PartialValuesOf<typeof tokens>[] = [{ bg }, { color: undefined }];
export const shapeValues: PartialContractValues<{ bg: null; color: { fg: null } }>[] = [
  { bg },
  { color: undefined },
];
