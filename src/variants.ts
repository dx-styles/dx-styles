import { readVariantAttributes } from "./internal.js";

export function readRecordValue<TValue>(
  record: Readonly<Record<string, TValue>>,
  key: string,
): TValue | undefined {
  return Object.prototype.hasOwnProperty.call(record, key) ? record[key] : undefined;
}

export function setRecordEntry<TKey extends string, TValue>(
  record: Partial<Record<TKey, TValue>>,
  key: TKey,
  value: TValue,
): void {
  Object.defineProperty(record, key, {
    configurable: true,
    enumerable: true,
    value,
    writable: true,
  });
}

function normalizeSelection(
  selection?: Record<string, boolean | string | undefined>,
): Partial<Record<string, string>> {
  if (selection === undefined) {
    return {};
  }

  return Object.keys(selection).reduce<Partial<Record<string, string>>>((acc, key) => {
    const value = selection[key];

    if (typeof value === "object" && value !== null) {
      // As a key, the list `["sm"]` reads as "sm". A symbol selects no variant, and no default either.
      setRecordEntry(acc, key, Symbol() as never);
    } else if (value !== undefined) {
      setRecordEntry(acc, key, typeof value === "boolean" ? String(value) : value);
    }

    return acc;
  }, {});
}

export function resolveVariants(
  defaults: Record<string, string>,
  next?: Record<string, boolean | string | undefined>,
): Partial<Record<string, string>> {
  const resolvedSelection: Partial<Record<string, string>> = {};

  Object.keys(defaults).forEach((key) => {
    setRecordEntry(resolvedSelection, key, defaults[key]);
  });
  Object.entries(normalizeSelection(next)).forEach(([key, value]) => {
    if (value !== undefined) {
      setRecordEntry(resolvedSelection, key, value);
    }
  });

  return resolvedSelection;
}

type LowercaseLetter =
  | "a" | "b" | "c" | "d" | "e" | "f" | "g" | "h" | "i" | "j" | "k" | "l" | "m"
  | "n" | "o" | "p" | "q" | "r" | "s" | "t" | "u" | "v" | "w" | "x" | "y" | "z";
type Digit = "0" | "1" | "2" | "3" | "4" | "5" | "6" | "7" | "8" | "9";

/** An axis in kebab case, as `toKebabCase()` writes it. */
type KebabCase<
  TText extends string,
  TBefore extends string = "",
  TRead extends string = "",
> = string extends TText
  ? string
  : TText extends `${infer TFirst}${infer TRest}`
    ? KebabCase<
        TRest,
        TFirst,
        `${TRead}${TFirst extends Uppercase<LowercaseLetter> ? (TBefore extends Digit | LowercaseLetter ? "-" : "") : ""}${Lowercase<TFirst>}`
      >
    : TRead;

/** What `variantAttributes()` gives for a selection of a recipe: `"data-size"` for the axis `size`. */
// A mapped type of its own: declarations of a kit then name it. Of an alias of `Partial` TypeScript
// writes the body, and cuts the recursion off, so that the names of the attributes are lost.
export type VariantAttributes<TSelection = Record<string, string>> = {
  [TAxis in keyof TSelection & string as `data-${KebabCase<TAxis>}`]?: string;
};

/**
 * Gives the chosen variants of a recipe as attributes, `{ "data-size": "sm" }`, for the elements of
 * the parts that the recipe lists in its option `variantAttributes`. An axis that the selection
 * leaves out has its default.
 */
// Takes a recipe by its call, so that one of a library with another copy of dx-styles passes too.
export function variantAttributes<TSelection = Record<string, string>>(
  recipe: (selection?: TSelection) => unknown,
  selection?: NoInfer<TSelection>,
): VariantAttributes<TSelection> {
  const { defaultVariants, variantAttributes: table } = readVariantAttributes(recipe);
  const chosen = resolveVariants(defaultVariants, selection as Parameters<typeof resolveVariants>[1]);

  return Object.assign(
    {},
    ...Object.entries(table).map(([axis, values]) => {
      const value = chosen[axis];
      return value === undefined ? undefined : readRecordValue(values, value);
    }),
  ) as VariantAttributes<TSelection>;
}
