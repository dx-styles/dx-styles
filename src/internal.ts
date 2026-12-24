import type { Properties, PropertiesFallback } from "csstype";

import {
  assertDeclaration,
  assertDeclaredName,
  assertStyleDeclarations,
  buildContract,
  type ContractObject,
  emptyValue as EMPTY_VALUE,
  fallbackVar as buildFallbackVar,
  flattenContractAssignments,
  hashString,
  isPlainObject,
  readNameAlone,
  readReferenceName,
  type Stability,
  stableStringify,
} from "./contract-core.js";
import {
  buildExtension,
  buildParts,
  readRecipePart,
  readRecipeSlots,
  type RecipeAttributes,
} from "./parts-core.js";
import {
  composeAtomicClassNames,
  DX_STYLES_DESCRIPTOR_KEY,
  STYLE_HANDLE_DESCRIPTOR_KIND,
} from "./style-handle-contract.js";
import {
  addHandleClassName,
  createStyleHandleRegistry,
  normalizeStyleHandleClassName,
  type StyleHandleRegistry,
} from "./style-handle-support.js";
import {
  assertSelector,
  buildTheme,
  buildThemeClassName,
  checkSublayerRange,
  readThemeOptions,
  type ThemeCall,
  type ThemeRules,
} from "./theme-core.js";

export { DX_STYLES_DESCRIPTOR_KEY, STYLE_HANDLE_DESCRIPTOR_KIND } from "./style-handle-contract.js";

const WYW_META_KEY = "__wyw_meta";
const RECIPE_DEFINITION_KEY = Symbol.for("dx-styles.recipeDefinition");
const SLOT_RECIPE_DEFINITION_KEY = Symbol.for("dx-styles.slotRecipeDefinition");
const CSS_CLASS_NAME_PREFIX = "dxs";
const KEYFRAMES_NAME_PREFIX = "dxk";

export type StylePrimitive = number | string;
export type StyleLeafValue = readonly StylePrimitive[] | StylePrimitive;
type StyleEntry = false | null | StyleLeafValue | StyleObject | true | undefined;

/**
 * Authoring shape of a style object.
 *
 * `PropertiesFallback` supplies the known CSS properties, so editors complete
 * property names and their values (and arrays stay legal as fallback values).
 * The `$rtl`/`$noflip` markers are declared explicitly so they are completed
 * too — `assertValidStyleEntry` rejects any value other than `true`. The string
 * index signature is the deliberate escape hatch: custom properties, nested
 * selectors, at-rules, and properties `csstype` does not know yet.
 */
export type StyleObject = PropertiesFallback<number | string> & {
  readonly $noflip?: true;
  readonly $rtl?: true;
} & {
  readonly [key: string]: StyleEntry;
};

export interface StyleDescriptorCarrier {
  readonly [DX_STYLES_DESCRIPTOR_KEY]?: unknown;
}

/**
 * A class name produced by `css()`, `recipe()`, or `slotRecipe()`.
 *
 * Modelled as a template literal rather than a `string & { brand }`
 * intersection on purpose. An intersection is an object type, so TypeScript
 * offers every `String` member as a completion inside any object literal
 * contextually typed by `StylePart` — which is what made IntelliSense inside
 * `css({ ... })` useless. A template literal is a plain string subtype: it
 * contributes no completions while still rejecting arbitrary strings, which
 * `resolveStylePart` throws on at runtime.
 */
export type CssClassName = `${typeof CSS_CLASS_NAME_PREFIX}_${string}`;

/**
 * An animation name produced by `keyframes()`. Same modelling as
 * `CssClassName`: a template-literal string subtype, so it contributes no
 * completions inside object literals while rejecting arbitrary strings.
 */
export type KeyframesName = `${typeof KEYFRAMES_NAME_PREFIX}_${string}`;

/**
 * A single keyframe: declarations only. Nested selectors and at-rules are
 * invalid inside @keyframes and are rejected at build time and runtime alike.
 */
export type KeyframeFrame = PropertiesFallback<number | string> & {
  readonly [key: string]: StyleLeafValue | undefined;
};

export interface KeyframesConfig {
  readonly [frame: string]: KeyframeFrame;
}

/**
 * A class of a library that `css()` takes as a style. Its one key is a string, so that a
 * handle passes between copies of dx-styles.
 */
export interface StyleHandle {
  readonly __dxStyles: unknown;
}

export type StylePart =
  | CssClassName
  | false
  | null
  | StyleHandle
  | StyleDescriptorCarrier
  | StyleObject
  | undefined;

/** The handle of any part of any block, for APIs that take one. */
export interface AnyPart {
  readonly block: string;
  readonly className: string;
  readonly is: object;
  readonly key: string;
  readonly kind: "dx-styles/part";
  readonly not: object;
  readonly selector: string;
  readonly version: 1;
  readonly when: object;
}

/**
 * How an element shows a state. `true` is the presence of an attribute named `data-`
 * and the state in kebab case, `data-focus-ring` for `focusRing`, and a list is one of
 * the values of that attribute. An object names another attribute, one value, or both,
 * or an attribute with a list of values. `selector` is one compound of classes,
 * pseudo-classes and attribute selectors, such as `:focus-visible`.
 */
export type StateEntry =
  | true
  | readonly string[]
  | { readonly attribute?: string; readonly value?: string }
  | { readonly attribute?: string; readonly values: readonly string[] }
  | { readonly selector: string };

/** The states of a library by their names. The components of a library share one. */
export interface StateVocabulary {
  readonly [name: string]: StateEntry;
}

export interface PartSpec<TState extends string = string> {
  /** The class of the part, as written, in place of the one from the block and the key. */
  readonly className?: string;
  /** States of this part alone. Another part may have a state of the same name. */
  readonly localStates?: StateVocabulary;
  /** The states that the part shows, by their names in the option `states`. */
  readonly states?: readonly TState[];
}

/** The parts of a component by their keys. The part `root` has the class of the block. */
export interface PartSpecs<TState extends string = string> {
  readonly [key: string]: PartSpec<TState>;
}

type ListedStates<TSpec> = TSpec extends {
  readonly states: readonly (infer TState extends string)[];
}
  ? TState
  : never;

/** The handle of a part. A local state goes before a state of its name that the part does not list. */
type PartOf<TVocab, TSpec> = TSpec extends { readonly localStates: infer TLocal extends object }
  ? Part<TLocal & Omit<TVocab, keyof TLocal>, ListedStates<TSpec> | (keyof TLocal & string)>
  : Part<TVocab, ListedStates<TSpec>>;

type ValuesOf<TEntry> = TEntry extends readonly (infer TValue extends string)[]
  ? TValue
  : TEntry extends { readonly values: readonly (infer TValue extends string)[] }
    ? TValue
    : never;

/** A selector for each state, and for a state with a list of values one per value and `any`. */
export type StateSelectors<TVocab, TNames extends string> = {
  readonly [TName in TNames]: [ValuesOf<TVocab[TName & keyof TVocab]>] extends [never]
    ? string
    : { readonly [TValue in "any" | ValuesOf<TVocab[TName & keyof TVocab]>]: string };
};

/** The handle of a part. Each of its strings is one compound selector or a class. */
export interface Part<TVocab, TNames extends string> {
  readonly block: string;
  /** The class to put on the element. */
  readonly className: string;
  /** The keys of a style of the part itself: `&[data-side="top"]`. */
  readonly is: StateSelectors<TVocab, TNames>;
  readonly key: string;
  readonly kind: "dx-styles/part";
  /** The keys of a style of the part itself where the state does not hold. */
  readonly not: StateSelectors<TVocab, TNames>;
  /** The class as a selector: `.acme-select__popup`. */
  readonly selector: string;
  readonly version: 1;
  /** The part in the state, for a style of another element: `.acme-select[disabled]`. */
  readonly when: StateSelectors<TVocab, TNames>;
}

/** The declaration of a block, as other calls of dx-styles read it. */
export interface BlockMeta<TBlock extends string, TVocab, TSpecs> {
  readonly name: TBlock;
  readonly parts: TSpecs;
  readonly states: TVocab;
  readonly version: 1;
}

/** The value of `defineParts()`: a handle for each part, and the declaration under `$block`. */
export type Block<TBlock extends string, TVocab, TSpecs> = {
  readonly [TKey in keyof TSpecs & string]: PartOf<TVocab, TSpecs[TKey]>;
} & { readonly $block: BlockMeta<TBlock, TVocab, TSpecs> };

/** The declaration of an extension, as other calls of dx-styles read it. */
export interface ExtensionMeta<TBlock extends string> {
  readonly block: TBlock;
  /** The declarations of the parts of the block that the extension lists. */
  readonly blockParts: object;
  /** The declarations of the parts that it adds. */
  readonly parts: object;
  /** The states that the block does not have. */
  readonly states: object;
  readonly version: 1;
}

/**
 * The value of `extendParts()`: a handle for each part that the call lists, with the
 * states of the block and its own, and the declaration under `$extension`.
 *
 * Let TypeScript infer it. An annotation with `typeof` a block of another package changes
 * with the version that an application installs, and the published value does not.
 */
export type Extension<
  TBase extends { readonly $block: BlockMeta<string, unknown, unknown> },
  TSpecs,
  // eslint-disable-next-line @typescript-eslint/no-empty-object-type -- an extension without states of its own
  TStates = {},
> = {
  readonly [TKey in keyof TSpecs & string]: (TKey extends keyof TBase ? TBase[TKey] : unknown) &
    PartOf<TBase["$block"]["states"] & TStates, TSpecs[TKey]>;
} & { readonly $extension: ExtensionMeta<TBase["$block"]["name"]> };

/**
 * A leaf of a contract shape: `null` takes its name from its keys, a string is
 * its name, and an object may set both a name and a default.
 */
export type ContractLeaf =
  | null
  | string
  | {
      /** The heading for the property in reference docs, in place of the contract's `category`. */
      readonly $category?: string;
      /** Where the library's rules may declare the property, in place of the contract's `declaredOn`. */
      readonly $declaredOn?: readonly (AnyPart | "themes")[];
      /** The value of every reference to the leaf where nothing sets the property: a string, or 0. */
      readonly $default?: 0 | string;
      /** Marks the property as deprecated; a message names the replacement. */
      readonly $deprecated?: string | true;
      /** What the property is for, as reference docs print it. */
      readonly $description?: string;
      /** The name, by the rule of a string leaf: `--x` as written, `x` as `--<prefix>-x`. */
      readonly $name?: string;
      /** The stability of the property, in place of the contract's `stability`. */
      readonly $stability?: Stability;
    };

export interface ContractShape {
  readonly [key: string]: ContractLeaf | ContractShape;
}

export interface TokenContractOptions {
  /** How a key becomes a part of a name: as written, or in kebab case. Explicit names and the prefix stay as written. */
  readonly case?: "as-is" | "kebab";
  /** The heading for the properties in reference docs. dx-styles gives it no meaning. */
  readonly category?: string;
  /**
   * Where the library's own dx-styles rules may declare the properties: rules on
   * the listed parts, and theme calls where the list holds `"themes"`. An empty
   * list allows no place. No build checks the rules against the list yet.
   */
  readonly declaredOn?: readonly (AnyPart | "themes")[];
  /** Marks every property as deprecated; a message names the replacement. */
  readonly deprecated?: string | true;
  /** Whether the contract is private to the library. `true` by default with `naming: "hash"`, `false` otherwise. */
  readonly internal?: boolean;
  /** Whether a name comes from the keys of the leaf, or from their hash. */
  readonly naming?: "hash" | "readable";
  /** The first part of every name that does not start with `--`. */
  readonly prefix: string;
  /** The stability of the properties; `"stable"` by default. */
  readonly stability?: Stability;
}

/**
 * Whether a value of a shape is a group: an object that is not an array, unless
 * every key starts with `$`. An object leaf with a key of a later version stays
 * a leaf. The test does not distribute, so `TokenContract<ContractShape>` is a
 * record of leaves.
 */
type IsGroup<TValue> = [TValue] extends [object]
  ? [TValue] extends [readonly unknown[]]
    ? false
    : [keyof TValue] extends [never]
      ? true
      : [keyof TValue] extends [`$${string}`]
        ? false
        : true
  : false;

/**
 * A reference to a custom property: a leaf of a token contract or a
 * `createVar()` handle, the string `var(--name)` or `var(--name, <fallback>)`.
 * Usable as a style value; `setVar()` and `varName()` read its name.
 */
export type CssVar = string & { readonly __dxCssVar?: never };

/** The contract of a shape: the same object with a reference in place of each leaf. */
export type TokenContract<TShape> = {
  readonly [TKey in keyof TShape]: IsGroup<TShape[TKey]> extends true
    ? TokenContract<TShape[TKey]>
    : CssVar;
};

/** The keys of the leaves with a default. A key filter in the mapped types below would make large contracts slow to check. */
type DefaultedKeys<TShape> = {
  [TKey in keyof TShape]-?: IsGroup<TShape[TKey]> extends true
    ? never
    : TShape[TKey] extends { readonly $default: 0 | string }
      ? TKey
      : never;
}[keyof TShape];

/**
 * The values of a theme: a string or 0 for every leaf, except that a leaf with a
 * default may be left out. Values that change at run time, where a number is
 * allowed, are `PartialContractValues`.
 */
export type ContractValues<TShape> = {
  [TKey in Exclude<keyof TShape, DefaultedKeys<TShape>>]: IsGroup<TShape[TKey]> extends true
    ? ContractValues<TShape[TKey]>
    : 0 | string;
} & {
  [TKey in DefaultedKeys<TShape>]?: 0 | string;
};

export type PartialContractValues<TShape> = {
  [TKey in keyof TShape]?: IsGroup<TShape[TKey]> extends true
    ? PartialContractValues<TShape[TKey]>
    : CssValue;
};

/** Values for some leaves of a contract, typed from the contract itself. */
export type PartialValuesOf<TContract> = {
  [TKey in keyof TContract]?: TContract[TKey] extends string
    ? CssValue
    : PartialValuesOf<TContract[TKey]>;
};

/** A value of a custom property at run time. */
export type CssValue = number | string;

/** Custom properties and their values, for `style`, `css()` and the `extra` of a theme. */
export type VarAssignments = Record<`--${string}`, CssValue>;

/** The values of a theme, typed from the contract itself: a string or 0 for every leaf. */
export type ThemeValuesOf<TContract> = {
  [TKey in keyof TContract]: TContract[TKey] extends string
    ? 0 | string
    : ThemeValuesOf<TContract[TKey]>;
};

/** The values of a partial theme, typed from the contract itself: a string or 0 for some leaves. */
export type PartialThemeValuesOf<TContract> = {
  [TKey in keyof TContract]?: TContract[TKey] extends string
    ? 0 | string
    : PartialThemeValuesOf<TContract[TKey]>;
};

/** A value that `extra` leaves out, as `css()` does: `isDark && "dark"`. */
type Skipped = false | null | undefined;

/** The CSS properties that a theme may set on its element, such as `colorScheme`. */
export type ThemeProperties = {
  readonly [TProperty in keyof Properties<CssValue>]?: Properties<CssValue>[TProperty] | Skipped;
};

/** The conditions under which a theme may declare more. */
export type ThemeAtRules = {
  readonly [TRule in `@container ${string}` | `@media ${string}` | `@supports ${string}`]?:
    | Skipped
    | ThemeExtra;
};

/**
 * More declarations of a theme: custom properties, such as a result of
 * `assignVars()` or `setVar()`, CSS properties, and `@media`, `@supports` and
 * `@container` blocks of the same, nested to any depth.
 */
export type ThemeExtra = ThemeAtRules &
  ThemeProperties & { readonly [TName in `--${string}`]?: CssValue | Skipped };

export interface ThemeOptions {
  /** More declarations of the theme's rule. They follow the values, and at-rule blocks come last. */
  readonly extra?: ThemeExtra;
  /** The class name of the theme, as written: applications may use it in their markup. */
  readonly name?: string;
  /** Lets the theme leave out any leaf. It declares only what it is given. */
  readonly partial?: true;
  /**
   * The sublayer of the plugin option `cascade` that holds the theme: `"themes"`,
   * the default, or one that the build declares between `"themes"` and `"components"`.
   */
  readonly sublayer?: string;
}

export interface GlobalThemeOptions {
  /** More declarations of the rule. They follow the values, and at-rule blocks come last. */
  readonly extra?: ThemeExtra;
  /**
   * The sublayer of the plugin option `cascade` that holds the rule: `"tokens"`,
   * the default, or one that the build declares before `"components"`.
   */
  readonly sublayer?: string;
}

/** The type of `emptyValue`. */
export type CssEmptyValue = string & { readonly __dxCssEmptyValue?: never };

// A numeric key is its text, `"2"` for `{ 2: … }`. The other keys stay out of the template, since
// TypeScript assigns no `keyof TAxis & string` to a template over an open `TAxis`.
type VariantAxisValue<TAxis extends Record<string, unknown>> =
  | (keyof TAxis & string)
  | `${keyof TAxis & number}`
  | ("true" extends keyof TAxis ? boolean : "false" extends keyof TAxis ? boolean : never);

type VariantAxisSelection<TVariants extends Record<string, Record<string, unknown>>> = {
  [TAxis in keyof TVariants]?: VariantAxisValue<TVariants[TAxis]>;
};
export type VariantDefinitions = Record<string, Record<string, StylePart>>;
export type VariantSelection<TVariants extends Record<string, Record<string, unknown>>> =
  VariantAxisSelection<TVariants>;
export type SlotVariantSelection<TVariants extends Record<string, Record<string, unknown>>> =
  VariantAxisSelection<TVariants>;
type CompoundVariantConfig<
  TVariants extends Record<string, Record<string, unknown>>,
  TCss,
> = Readonly<VariantAxisSelection<TVariants> & { css: TCss }>;

export interface RecipeConfig<TVariants extends VariantDefinitions = VariantDefinitions> {
  /** The part of a component that the recipe styles. Its class stands before those of the styles. */
  readonly part?: AnyPart;
  readonly base?: StylePart;
  readonly compoundVariants?: readonly CompoundVariantConfig<TVariants, StylePart>[];
  readonly defaultVariants?: VariantSelection<TVariants>;
  /** Declares that the part carries what `variantAttributes()` gives for the recipe. */
  readonly variantAttributes?: true;
  readonly variants?: TVariants;
}

export type SlotStyles<TSlot extends string> = Partial<Record<TSlot, StylePart>>;
export type SlotVariantDefinitions<TSlot extends string> = Record<
  string,
  Record<string, SlotStyles<TSlot>>
>;

export interface SlotRecipeConfig<
  TSlot extends string = string,
  TVariants extends SlotVariantDefinitions<TSlot> = SlotVariantDefinitions<TSlot>,
> {
  readonly slots: readonly TSlot[];
  readonly base?: SlotStyles<TSlot>;
  readonly compoundVariants?: readonly CompoundVariantConfig<TVariants, SlotStyles<TSlot>>[];
  readonly defaultVariants?: SlotVariantSelection<TVariants>;
  readonly variants?: TVariants;
}

/**
 * What an editor offers in `variants`, and the check of those of `slotRecipe<"root">(…)`:
 * `TVariants` is its default there, which has no axis. An inferred `TVariants` was checked by
 * its constraint, and a second type would double the time.
 */
type OfferedVariants<TVariants, TDefinitions> = [keyof TVariants] extends [never]
  ? TDefinitions
  : unknown;

/** The argument of `recipe()`. */
export type RecipeArgument<TVariants extends VariantDefinitions> = RecipeConfig<TVariants> & {
  readonly variants?: OfferedVariants<TVariants, VariantDefinitions>;
};

/** The keys of the parts of a block. */
export type PartKey<TParts> = Exclude<keyof TParts & string, "$block">;

/** The argument of `slotRecipe()`: the parts of a block, slots of the recipe, or both. */
export type SlotRecipeArgument<
  TSlot extends string,
  TVariants extends SlotVariantDefinitions<TSlot | PartKey<TParts>>,
  TParts extends { readonly $block: object },
> = Omit<SlotRecipeConfig<NoInfer<TSlot | PartKey<TParts>>, TVariants>, "slots"> &
  {
    // Over parts the check stays, for a misspelled part beside a right one.
    readonly variants?: [PartKey<TParts>] extends [never]
      ? OfferedVariants<TVariants, SlotVariantDefinitions<NoInfer<TSlot>>>
      : SlotVariantDefinitions<NoInfer<TSlot | PartKey<TParts>>>;
  } & (
    | {
        readonly parts: TParts;
        readonly slots?: readonly TSlot[];
        /** The parts that carry what `variantAttributes()` gives for the recipe. */
        readonly variantAttributes?: readonly PartKey<NoInfer<TParts>>[];
      }
    | {
        readonly parts?: undefined;
        readonly slots: readonly TSlot[];
        readonly variantAttributes?: undefined;
      }
  );

interface RuntimeRecipeCompoundVariant {
  readonly className: string;
  readonly matches: Record<string, string>;
}

export interface RuntimeRecipeDefinition extends RecipeAttributes {
  readonly baseClassName?: string;
  readonly compoundVariants: readonly RuntimeRecipeCompoundVariant[];
  readonly defaultVariants: Record<string, string>;
  readonly variantOrder: readonly string[];
  readonly variants: Record<string, Record<string, string>>;
}

interface RuntimeSlotRecipeCompoundVariant<TSlot extends string> {
  readonly classNames: Record<TSlot, string>;
  readonly matches: Record<string, string>;
}

export interface RuntimeSlotRecipeDefinition<TSlot extends string = string>
  extends RecipeAttributes {
  readonly baseClassNames: Record<TSlot, string>;
  readonly compoundVariants: readonly RuntimeSlotRecipeCompoundVariant<TSlot>[];
  readonly defaultVariants: Record<string, string>;
  readonly slots: readonly TSlot[];
  readonly variantOrder: readonly string[];
  readonly variants: Record<string, Record<string, Record<TSlot, string>>>;
}

// The declarations of a library print its variants. The constraint takes any value in an axis,
// so that an application reads variants of a form that a later dx-styles takes.
export type Recipe<TVariants extends Record<string, Record<string, unknown>> = VariantDefinitions> =
  (selection?: VariantSelection<TVariants>) => string;

export type SlotRecipe<
  TSlot extends string = string,
  TVariants extends Record<string, Record<string, unknown>> = SlotVariantDefinitions<TSlot>,
> = (selection?: SlotVariantSelection<TVariants>) => Record<TSlot, string>;

export type RecipeVariantProps<TRecipe> = TRecipe extends (selection?: infer TSelection) => unknown
  ? NonNullable<TSelection>
  : never;

export interface SplitRecipePropsResult<TVariantProps extends object, TProps extends object> {
  readonly otherProps: Omit<TProps, keyof TVariantProps>;
  readonly variantProps: TVariantProps;
}

/**
 * The style handles of a recipe. `TSelection` is what the recipe takes,
 * `RecipeVariantProps<typeof button>` and not `typeof button`. Without it every axis and
 * value compiles.
 */
export interface RecipeStyleHandles<TSelection = Record<string, string>> {
  readonly root: StyleHandle;
  readonly variants: {
    readonly [TAxis in keyof TSelection]-?: {
      readonly [TValue in Extract<TSelection[TAxis], string>]: StyleHandle;
    };
  };
}

/**
 * The style handles of a slot recipe. A slot has one where the recipe gives it a class, so
 * each may be `undefined`, which `css()` takes.
 */
export interface SlotRecipeStyleHandles<
  TSlot extends string = string,
  TSelection = Record<string, string>,
> {
  readonly slots: Readonly<Record<TSlot, StyleHandle | undefined>>;
  readonly variants: {
    readonly [TAxis in keyof TSelection]-?: {
      readonly [TValue in Extract<TSelection[TAxis], string>]: Readonly<
        Record<TSlot, StyleHandle | undefined>
      >;
    };
  };
}

interface PreevalMetadata {
  readonly className: string;
  readonly extends: null;
}

interface PreevalCssDescriptorPayload {
  readonly className: string;
  readonly classNameRefs: readonly string[];
  readonly kind: "css";
  readonly style: StyleObject;
}

export interface PreevalCssValue {
  readonly [DX_STYLES_DESCRIPTOR_KEY]: PreevalCssDescriptorPayload;
  readonly [WYW_META_KEY]: PreevalMetadata;
}

interface StyleHandlePayload {
  readonly className: string;
  readonly kind: typeof STYLE_HANDLE_DESCRIPTOR_KIND;
}

interface LooseCompoundVariant<TCss> {
  readonly css?: TCss;
  readonly [key: string]: unknown;
}

function recordEntries<TValue>(
  record: Readonly<Record<string, TValue>>,
): (readonly [string, TValue])[] {
  return Object.keys(record).map((key) => [key, record[key]] as const);
}

function setRecordEntry<TKey extends string, TValue>(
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

function isStyleObject(value: unknown): value is StyleObject {
  return isPlainObject(value);
}

function isStylePrimitive(value: unknown): value is StylePrimitive {
  return typeof value === "number" || typeof value === "string";
}

function isStyleLeafArray(value: StyleEntry): value is readonly StylePrimitive[] {
  return Array.isArray(value) && value.every(isStylePrimitive);
}

export function readStyleHandleClassName(value: unknown): null | string {
  if (!isPlainObject(value)) {
    return null;
  }

  const descriptor = value[DX_STYLES_DESCRIPTOR_KEY];
  if (
    !isPlainObject(descriptor) ||
    descriptor.kind !== STYLE_HANDLE_DESCRIPTOR_KIND ||
    typeof descriptor.className !== "string"
  ) {
    return null;
  }

  return descriptor.className;
}

function hasDxStylesDescriptorKey(value: unknown): boolean {
  return isPlainObject(value) && Object.hasOwn(value, DX_STYLES_DESCRIPTOR_KEY);
}

function assertValidStyleEntry(key: string, value: StyleEntry): void {
  if (key.includes("[object Object]")) {
    throw new Error(
      `dx-styles style key "${key}" contains "[object Object]"; class values cannot be interpolated into selector keys. Use slotRecipe() or a literal class/data-attribute selector instead — see docs/migration. For a state of a part that has a list of values, add one of them or "any", as in popup.when.side.top.`,
    );
  }

  if (key === "$rtl" || key === "$noflip") {
    if (value !== true) {
      throw new Error(`dx-styles ${key} marker only accepts true.`);
    }

    return;
  }

  if (value === true) {
    throw new Error(
      `dx-styles style property "${key}" cannot be true; only $rtl and $noflip use boolean markers.`,
    );
  }

  if (readStyleHandleClassName(value) !== null) {
    throw new Error(
      `dx-styles style property "${key}" cannot reference a style handle; compose handles with css(handle, { ... }) instead.`,
    );
  }

  if (hasDxStylesDescriptorKey(value)) {
    throw new Error(
      `dx-styles style property "${key}" cannot embed a css()/recipe()/createTheme() result; compose class results as top-level css() parts instead.`,
    );
  }

  if (Array.isArray(value) && !isStyleLeafArray(value)) {
    throw new Error(`dx-styles style property "${key}" cannot use non-primitive array values.`);
  }

  if (
    value !== undefined &&
    value !== null &&
    value !== false &&
    !isStylePrimitive(value) &&
    !isStyleLeafArray(value) &&
    !isStyleObject(value)
  ) {
    throw new Error(
      `dx-styles style property "${key}" must be a primitive, primitive array, or nested style object.`,
    );
  }
}

function readCssDescriptorStyle(value: unknown): null | StyleObject {
  if (!isPlainObject(value)) {
    return null;
  }

  const descriptor = value[DX_STYLES_DESCRIPTOR_KEY];
  if (!isPlainObject(descriptor) || descriptor.kind !== "css" || !isStyleObject(descriptor.style)) {
    return null;
  }

  return descriptor.style;
}

function readCssDescriptorClassNameRefs(value: unknown): readonly string[] {
  if (!isPlainObject(value)) {
    return [];
  }

  const descriptor = value[DX_STYLES_DESCRIPTOR_KEY];
  if (!isPlainObject(descriptor) || descriptor.kind !== "css") {
    return [];
  }

  const { classNameRefs } = descriptor;
  return Array.isArray(classNameRefs)
    ? classNameRefs.filter((className): className is string => typeof className === "string")
    : [];
}

function isCssDescriptor(value: unknown): value is PreevalCssValue {
  return readCssDescriptorStyle(value) !== null;
}

function cloneStyleObject(style: StyleObject): StyleObject {
  return recordEntries(style).reduce<Record<string, StyleEntry>>((acc, [key, value]) => {
    assertValidStyleEntry(key, value);

    let nextValue: StyleEntry = value;

    if (isStyleLeafArray(value)) {
      nextValue = [...value];
    } else if (isStyleObject(value)) {
      nextValue = cloneStyleObject(value);
    }

    return {
      ...acc,
      [key]: nextValue,
    };
  }, {});
}

function mergeStyleObjects(base: StyleObject, next: StyleObject): StyleObject {
  return recordEntries(next).reduce((acc, [key, value]) => {
    assertValidStyleEntry(key, value);

    if (value === undefined || value === null || value === false) {
      return acc;
    }

    const current = acc[key];
    let nextValue: Exclude<StyleEntry, false | null | undefined> = value;

    if (isStyleObject(current) && isStyleObject(value)) {
      nextValue = mergeStyleObjects(current, value);
    } else if (isStyleLeafArray(value)) {
      nextValue = [...value];
    } else if (isStyleObject(value)) {
      nextValue = cloneStyleObject(value);
    }

    return {
      ...acc,
      [key]: nextValue,
    };
  }, cloneStyleObject(base));
}

function resolveStylePart(
  part: unknown,
  readToken: (token: string) => null | StyleObject,
): StyleObject {
  if (part === undefined || part === null || part === false) {
    return {};
  }

  if (typeof part === "string") {
    const styles = part
      .split(/\s+/u)
      .filter((token) => token.length > 0)
      .map(readToken);

    if (styles.some((style) => style === null)) {
      throw new Error(
        "dx-styles css() supports only previously declared css() results for string composition.",
      );
    }

    return styles.reduce<StyleObject>((acc, value) => mergeStyleObjects(acc, value ?? {}), {});
  }

  if (readStyleHandleClassName(part) !== null) {
    return {};
  }

  if (isCssDescriptor(part)) {
    return cloneStyleObject(part[DX_STYLES_DESCRIPTOR_KEY].style);
  }

  if (hasDxStylesDescriptorKey(part)) {
    throw new Error(
      "dx-styles css() supports only style objects and previously declared css() results.",
    );
  }

  if (isStyleObject(part)) {
    return cloneStyleObject(part);
  }

  throw new Error(
    "dx-styles css() supports only style objects and previously declared css() results.",
  );
}

/**
 * The class tokens of the style handles that this copy of dx-styles knows. They
 * are kept apart from the registry, so that a page that makes handles and does
 * not call `css()` does not load its runtime.
 */
const runtimeHandleClassNames = new Set<string>();

let runtimeStyleHandleRegistry: StyleHandleRegistry<StyleObject> | undefined;

/**
 * The styles that this copy of dx-styles knows. The registry is made on the
 * first use: a call at the top level of the module would keep the runtime of
 * `css()` in every page, one that imports only `cx()` or `varName()` too.
 */
function getRuntimeStyleHandleRegistry(): StyleHandleRegistry<StyleObject> {
  runtimeStyleHandleRegistry ??= createStyleHandleRegistry<StyleObject>({
    cloneStyle: cloneStyleObject,
    createEmptyStyle: () => ({}),
    handleClassNames: runtimeHandleClassNames,
    normalizeStyleParts(parts, readToken) {
      return parts.reduce<StyleObject>(
        (acc, part) => mergeStyleObjects(acc, resolveStylePart(part, readToken)),
        {},
      );
    },
    readCssDescriptorClassNameRefs,
    readStyleHandleClassName,
  });

  return runtimeStyleHandleRegistry;
}

export function normalizeStyleParts(parts: readonly StylePart[]): StyleObject {
  return getRuntimeStyleHandleRegistry().normalizeStyleParts(parts);
}

export function collectStyleHandleClassNames(parts: readonly StylePart[]): string[] {
  return getRuntimeStyleHandleRegistry().collectStyleHandleClassNames(parts);
}

export function cx(...classNames: readonly (false | null | string | undefined)[]): string {
  return composeAtomicClassNames(...classNames);
}

export function toCssClassName(value: string): CssClassName {
  const normalizedClassName = cx(value);

  if (normalizedClassName.length === 0) {
    throw new Error("dx-styles css() produced an invalid class name.");
  }

  return normalizedClassName as CssClassName;
}

export function createRuntimeClassName(prefix: string, value: unknown): string {
  return `${prefix}_${hashString(stableStringify(value))}`;
}

function assertValidKeyframeKey(key: string): void {
  if (key === "$rtl" || key === "$noflip") {
    throw new Error(`dx-styles keyframes() does not support the ${key} marker inside frames.`);
  }

  if (key.includes("[object Object]")) {
    throw new Error(
      `dx-styles keyframes() key "${key}" contains "[object Object]"; class values cannot be interpolated into keyframe keys.`,
    );
  }
}

function assertFiniteKeyframeValue(
  frame: string,
  property: string,
  value: StyleLeafValue,
): void {
  const values = Array.isArray(value) ? value : [value];

  if (values.some((entry) => typeof entry === "number" && !Number.isFinite(entry))) {
    throw new Error(
      `dx-styles keyframes() frame "${frame}" property "${property}" must use finite numbers.`,
    );
  }
}

function expectKeyframesFrames(
  value: unknown,
): Record<string, Record<string, StyleLeafValue>> {
  if (!isPlainObject(value) || hasDxStylesDescriptorKey(value)) {
    throw new Error("dx-styles keyframes() requires a statically analyzable keyframes object.");
  }

  return recordEntries(value).reduce<Record<string, Record<string, StyleLeafValue>>>(
    (frames, [frame, frameValue]) => {
      assertValidKeyframeKey(frame);

      if (!isPlainObject(frameValue) || hasDxStylesDescriptorKey(frameValue)) {
        throw new Error(
          `dx-styles keyframes() frame "${frame}" must be a plain style object of declarations.`,
        );
      }

      const declarations = recordEntries(frameValue as Record<string, StyleEntry>).reduce<
        Record<string, StyleLeafValue>
      >(
        (acc, [property, propertyValue]) => {
          assertValidKeyframeKey(property);

          if (propertyValue === undefined || propertyValue === null || propertyValue === false) {
            return acc;
          }

          if (isPlainObject(propertyValue)) {
            throw new Error(
              `dx-styles keyframes() frame "${frame}" cannot contain nested selectors ("${property}").`,
            );
          }

          if (Array.isArray(propertyValue) && !isStyleLeafArray(propertyValue)) {
            throw new Error(
              `dx-styles keyframes() frame "${frame}" property "${property}" cannot use non-primitive array values.`,
            );
          }

          if (!isStylePrimitive(propertyValue) && !isStyleLeafArray(propertyValue)) {
            throw new Error(
              `dx-styles keyframes() frame "${frame}" property "${property}" must be a primitive or primitive array.`,
            );
          }

          assertFiniteKeyframeValue(frame, property, propertyValue);
          assertDeclaration(`dx-styles keyframes() frame "${frame}"`, property, propertyValue);

          return {
            ...acc,
            [property]: isStyleLeafArray(propertyValue) ? [...propertyValue] : propertyValue,
          };
        },
        {},
      );

      return {
        ...frames,
        [frame]: declarations,
      };
    },
    {},
  );
}

export function keyframes(frames: KeyframesConfig): KeyframesName {
  return createRuntimeClassName(
    KEYFRAMES_NAME_PREFIX,
    expectKeyframesFrames(frames),
  ) as KeyframesName;
}

function getDescriptorClassName(value: PreevalCssValue): CssClassName {
  return value[WYW_META_KEY].className as CssClassName;
}

/** Checks the declarations of a style object; `call` names the call and the part of it that holds the object. */
function checkStylePart(call: string, part: unknown): void {
  if (isStyleObject(part) && !hasDxStylesDescriptorKey(part)) {
    assertStyleDeclarations(call, part);
  }
}

export function createCssDescriptor(...parts: StylePart[]): PreevalCssValue {
  const classNameRefs = collectStyleHandleClassNames(parts);
  const style = normalizeStyleParts(parts);
  parts.forEach((part) => {
    checkStylePart("css()", part);
  });
  const className = toCssClassName(createRuntimeClassName(CSS_CLASS_NAME_PREFIX, style));

  getRuntimeStyleHandleRegistry().registerStyle(className, style);

  return {
    [DX_STYLES_DESCRIPTOR_KEY]: {
      className,
      classNameRefs,
      kind: "css",
      style,
    },
    [WYW_META_KEY]: {
      className,
      extends: null,
    },
  };
}

function normalizeHandleClassName(className: string): string {
  return normalizeStyleHandleClassName(className);
}

export function createStyleHandle(className: string): StyleHandle {
  const descriptor: StyleHandlePayload = Object.freeze({
    className: normalizeHandleClassName(className),
    kind: STYLE_HANDLE_DESCRIPTOR_KIND,
  });

  addHandleClassName(runtimeHandleClassNames, descriptor.className);

  return Object.freeze({ [DX_STYLES_DESCRIPTOR_KEY]: descriptor });
}

export function attachRuntimeRecipeDefinition<TVariants extends VariantDefinitions>(
  recipe: (selection?: VariantSelection<TVariants>) => string,
  definition: RuntimeRecipeDefinition,
): Recipe<TVariants> {
  Object.defineProperty(recipe, RECIPE_DEFINITION_KEY, {
    configurable: false,
    enumerable: false,
    value: definition,
    writable: false,
  });

  return recipe;
}

export function attachRuntimeSlotRecipeDefinition<
  TSlot extends string,
  TVariants extends SlotVariantDefinitions<TSlot>,
>(
  recipe: (selection?: SlotVariantSelection<TVariants>) => Record<TSlot, string>,
  definition: RuntimeSlotRecipeDefinition<TSlot>,
): SlotRecipe<TSlot, TVariants> {
  Object.defineProperty(recipe, SLOT_RECIPE_DEFINITION_KEY, {
    configurable: false,
    enumerable: false,
    value: definition,
    writable: false,
  });

  return recipe;
}

function readRuntimeRecipeDefinition(
  recipe: object,
  operation = "recipe style handles",
): RuntimeRecipeDefinition {
  const definition = (recipe as { [RECIPE_DEFINITION_KEY]?: RuntimeRecipeDefinition })[
    RECIPE_DEFINITION_KEY
  ];
  if (definition === undefined) {
    throw new Error(`dx-styles ${operation} requires a dx-styles recipe.`);
  }

  return definition;
}

function readRuntimeSlotRecipeDefinition(
  recipe: object,
  operation = "slot recipe style handles",
): RuntimeSlotRecipeDefinition {
  const definition = (recipe as { [SLOT_RECIPE_DEFINITION_KEY]?: RuntimeSlotRecipeDefinition })[
    SLOT_RECIPE_DEFINITION_KEY
  ];
  if (definition === undefined) {
    throw new Error(`dx-styles ${operation} requires a dx-styles slotRecipe.`);
  }

  return definition;
}

function isObjectLike(value: unknown): value is object {
  return (typeof value === "object" && value !== null) || typeof value === "function";
}

function copyEnumerableOwnProperty(source: object, target: object, key: PropertyKey): void {
  const descriptor = Object.getOwnPropertyDescriptor(source, key);
  if (descriptor?.enumerable !== true) {
    return;
  }

  Object.defineProperty(target, key, {
    configurable: true,
    enumerable: true,
    value: Reflect.get(source, key),
    writable: true,
  });
}

function splitPropsByVariantOrder<TVariantProps extends object, TProps extends object>(
  props: TProps,
  variantOrder: readonly string[],
  operation: string,
): SplitRecipePropsResult<TVariantProps, TProps> {
  if (!isObjectLike(props)) {
    throw new Error(`dx-styles ${operation} requires a props object.`);
  }

  const variantNames = new Set(variantOrder);
  const variantProps = {};
  const otherProps = {};

  Reflect.ownKeys(props).forEach((key) => {
    const target = typeof key === "string" && variantNames.has(key) ? variantProps : otherProps;
    copyEnumerableOwnProperty(props, target, key);
  });

  return {
    otherProps: otherProps as Omit<TProps, keyof TVariantProps>,
    variantProps: variantProps as TVariantProps,
  };
}

// The functions below read the call signature: from a recipe of another copy of dx-styles,
// TypeScript infers what it takes, and not its variants.
export function splitRecipeProps<TSelection extends object, TProps extends object>(
  recipe: (selection?: TSelection) => string,
  props: TProps,
): SplitRecipePropsResult<TSelection, TProps> {
  const definition = readRuntimeRecipeDefinition(recipe, "splitRecipeProps()");
  return splitPropsByVariantOrder<TSelection, TProps>(
    props,
    definition.variantOrder,
    "splitRecipeProps()",
  );
}

export function splitSlotRecipeProps<TSelection extends object, TProps extends object>(
  recipe: (selection?: TSelection) => Record<string, string>,
  props: TProps,
): SplitRecipePropsResult<TSelection, TProps> {
  const definition = readRuntimeSlotRecipeDefinition(recipe, "splitSlotRecipeProps()");
  return splitPropsByVariantOrder<TSelection, TProps>(
    props,
    definition.variantOrder,
    "splitSlotRecipeProps()",
  );
}

export function createRecipeStyleHandles<TSelection = Record<string, string>>(
  recipe: (selection?: TSelection) => string,
): RecipeStyleHandles<TSelection> {
  const definition = readRuntimeRecipeDefinition(recipe);
  if (definition.baseClassName === undefined || definition.baseClassName.length === 0) {
    throw new Error("dx-styles recipe style handles require a base style.");
  }

  return {
    root: createStyleHandle(definition.baseClassName),
    variants: Object.fromEntries(
      Object.entries(definition.variants).map(([axis, values]) => [
        axis,
        Object.fromEntries(
          Object.entries(values).map(([value, className]) => [value, createStyleHandle(className)]),
        ),
      ]),
    ) as RecipeStyleHandles<TSelection>["variants"],
  };
}

export function createSlotRecipeStyleHandles<
  TSlot extends string,
  TSelection = Record<string, string>,
>(
  recipe: (selection?: TSelection) => Record<TSlot, string>,
): SlotRecipeStyleHandles<TSlot, TSelection> {
  const definition = readRuntimeSlotRecipeDefinition(recipe);
  const slots: Partial<Record<string, StyleHandle>> = {};
  const variants: Record<string, Record<string, Partial<Record<string, StyleHandle>>>> = {};

  definition.slots.forEach((slot) => {
    const className = definition.baseClassNames[slot];
    if (className.length > 0) {
      setRecordEntry(slots, slot, createStyleHandle(className));
    }
  });

  Object.entries(definition.variants).forEach(([axis, values]) => {
    const handlesByValue: Record<string, Partial<Record<string, StyleHandle>>> = {};

    Object.entries(values).forEach(([value, slotClassNames]) => {
      const classNamesBySlot: Record<string, string> = slotClassNames;
      const handlesBySlot: Partial<Record<string, StyleHandle>> = {};

      Object.entries(classNamesBySlot).forEach(([slot, className]) => {
        if (className.length > 0) {
          setRecordEntry(handlesBySlot, slot, createStyleHandle(className));
        }
      });

      setRecordEntry(handlesByValue, value, handlesBySlot);
    });

    setRecordEntry(variants, axis, handlesByValue);
  });

  return { slots, variants } as SlotRecipeStyleHandles<TSlot, TSelection>;
}

/** The options of a theme call, with the check of the sublayer that needs no build. */
function readRuntimeThemeOptions(call: ThemeCall, options: unknown): ThemeRules {
  const rules = readThemeOptions(call, options);

  if (rules.sublayer !== undefined) {
    checkSublayerRange(call, rules.sublayer);
  }

  return rules;
}

/** The class of a theme without the build plugin. */
export function createTheme(contract: object, values: object, options?: ThemeOptions): string {
  const rules = readRuntimeThemeOptions("createTheme", options);

  return buildThemeClassName(buildTheme(contract, values, rules), rules);
}

/**
 * Gives values to leaves of a token contract on a selector of your own, such as
 * `:root` for the defaults of a library or `[data-theme="dark"]` for a theme, and
 * returns the contract.
 *
 * It declares only the leaves it is given. The build writes the rule and leaves
 * the contract in place of the call, so the contract is a name, such as `tokens`
 * or `kit.tokens`. It also removes an import that only styles read, so import the
 * module bare, `import "./tokens"`, and list it in `sideEffects` of a library's
 * `package.json`: a bundler drops the rule otherwise.
 */
export function createGlobalTheme<const TContract extends object>(
  selector: string,
  contract: TContract & ContractObject,
  values: PartialThemeValuesOf<TContract>,
  options?: GlobalThemeOptions,
): TContract {
  const rules = readRuntimeThemeOptions("createGlobalTheme", options);
  buildTheme(contract, values, rules);
  assertSelector(selector);

  return contract;
}

export function createTokenContract<const TShape extends ContractShape>(
  shape: TShape,
  options: TokenContractOptions,
): TokenContract<TShape> {
  return buildContract(shape, options).contract as TokenContract<TShape>;
}

/**
 * Declares the parts of a component and the states that they show, and returns a
 * handle for each part: its class, and the selectors of its states.
 *
 * The classes are public names, `acme-select` for the part `root` and
 * `acme-select__item-indicator` for `itemIndicator`, unless a part has a
 * `className`. The call writes no CSS. The build leaves the handles in its place
 * as a plain object, so that an application reads them without running the library.
 */
export function defineParts<
  const TBlock extends string,
  const TSpecs extends PartSpecs<keyof TVocab & string>,
  // eslint-disable-next-line @typescript-eslint/no-empty-object-type -- the published states of a block without any
  const TVocab extends StateVocabulary = {},
>(
  block: TBlock,
  parts: TSpecs,
  options?: { readonly states?: TVocab },
): Block<TBlock, TVocab, TSpecs> {
  return buildParts(block, parts, options) as unknown as Block<TBlock, TVocab, TSpecs>;
}

/**
 * Adds parts to a block that another module or package declares, and states to the
 * parts that it has. Returns a handle for each part that the call lists.
 *
 * The result holds a copy of the parts of the block that it lists. In an application
 * `{ ...select, ...northwindSelect }` joins the block and the extension. As with
 * `defineParts()`, the call writes no CSS, and the build leaves a plain object in its
 * place.
 */
export function extendParts<
  const TBlock extends string,
  TVocab,
  TSpecs,
  const TMore extends PartSpecs<(keyof TStates | keyof TVocab) & string>,
  // eslint-disable-next-line @typescript-eslint/no-empty-object-type -- an extension without states of its own
  const TStates extends StateVocabulary = {},
>(
  block: { readonly $block: BlockMeta<TBlock, TVocab, TSpecs> },
  parts: TMore,
  options?: { readonly states?: TStates },
): Extension<
  Block<TBlock, TVocab, { readonly [TKey in keyof TMore & keyof TSpecs]: TSpecs[TKey] }>,
  TMore,
  TStates
> {
  return buildExtension(block, parts, options) as never;
}

export function assignVars(contract: object, values: object): VarAssignments {
  return flattenContractAssignments(contract, values, {
    call: "assignVars()",
    invalidValue: (path) => `Invalid variable value for "${path[path.length - 1]}".`,
    readReference: readNameAlone,
  });
}

let runtimeVarCounter = 0;

/**
 * Declares a private CSS custom property. This is a dx-styles WyW tag: at build
 * time the call is replaced with a slug-scoped hashed name. The runtime body here
 * is only a fallback for non-extracted paths (e.g. SSR/tests without the plugin).
 */
export function createVar(): CssVar {
  runtimeVarCounter += 1;
  return `var(--dx-r${runtimeVarCounter.toString(36)})` as CssVar;
}

/**
 * Reads the `--name` of a reference: a `createVar()` handle, a leaf of a token
 * contract, or a hand-written `var()`, each with or without a fallback. It does
 * not look at the text after the comma; `parseVarRef()` checks it.
 */
export function varName(ref: CssVar): `--${string}` {
  return readReferenceName("dx-styles varName() argument", ref);
}

export { type ContractObject, parseVarRef, type Stability } from "./contract-core.js";

/**
 * The empty value of a custom property, `var(--dx-styles-empty,)`: a reference
 * with an empty fallback to a property that nobody declares.
 */
export const emptyValue: CssEmptyValue = EMPTY_VALUE;

/**
 * Builds a reference that falls back to each further argument in turn:
 * `fallbackVar(a, b, "4px")` gives `var(--a, var(--b, 4px))`. A reference that
 * has a default keeps it, and the arguments follow it.
 */
export function fallbackVar(first: CssVar, ...rest: readonly (0 | CssVar | string)[]): CssVar {
  return buildFallbackVar(first, ...rest) as CssVar;
}

/** Declares a value for the custom property of a reference: `css(setVar(bg, "red"))`. */
export function setVar(ref: CssVar, value: CssValue): VarAssignments {
  const name = readReferenceName("dx-styles setVar() argument", ref);
  assertDeclaredName("dx-styles setVar()", name);
  return { [name]: value };
}

export function css(...parts: StylePart[]): CssClassName {
  const descriptor = createCssDescriptor(...parts);
  const styleHandleClassNames = descriptor[DX_STYLES_DESCRIPTOR_KEY].classNameRefs;
  const ownStyleClassName =
    Object.keys(descriptor[DX_STYLES_DESCRIPTOR_KEY].style).length > 0 ||
    styleHandleClassNames.length === 0
      ? getDescriptorClassName(descriptor)
      : undefined;

  return toCssClassName(cx(...styleHandleClassNames, ownStyleClassName));
}

function toOptionalClassName(part: false | null | StylePart | undefined): string | undefined {
  return part === undefined || part === null || part === false ? undefined : css(part);
}

function expectSlotStylePart(value: unknown): StylePart | undefined {
  if (value === undefined || value === null || value === false) {
    return value;
  }

  if (typeof value === "string") {
    return toCssClassName(value);
  }

  if (isCssDescriptor(value) || isStyleObject(value)) {
    return value;
  }

  throw new Error(
    "dx-styles css() supports only style objects and previously declared css() results.",
  );
}

function expectSlotStyleMap(
  styles: unknown,
  slots: readonly string[],
  context: string,
): Partial<Record<string, StylePart>> {
  if (styles === undefined) {
    return {};
  }

  if (!isPlainObject(styles)) {
    throw new Error(`dx-styles slotRecipe() ${context} must be a slot style object.`);
  }

  const knownSlots = new Set(slots);

  return Object.entries(styles).reduce<Partial<Record<string, StylePart>>>((acc, [slot, style]) => {
    if (!knownSlots.has(slot)) {
      throw new Error(`dx-styles slotRecipe() ${context} references unknown slot "${slot}".`);
    }

    setRecordEntry(acc, slot, expectSlotStylePart(style));
    return acc;
  }, {});
}

function hasAllSlots<TSlot extends string>(
  slots: readonly TSlot[],
  value: Partial<Record<TSlot, string>>,
): value is Record<TSlot, string> {
  return slots.every((slot) => typeof value[slot] === "string");
}

function createSlotClassRecord<TSlot extends string>(
  slots: readonly TSlot[],
  styles: unknown,
  place: string,
  context = place,
  partClassNames?: ReadonlyMap<string, string>,
): Record<TSlot, string> {
  const slotStyles = expectSlotStyleMap(styles, slots, context);
  const result: Partial<Record<TSlot, string>> = {};

  slots.forEach((slot) => {
    const slotStyle = slotStyles[slot];
    checkStylePart(`slotRecipe() ${place} slot "${slot}"`, slotStyle);
    setRecordEntry(result, slot, cx(partClassNames?.get(slot), toOptionalClassName(slotStyle)));
  });

  if (!hasAllSlots(slots, result)) {
    throw new Error("Failed to build slot class record.");
  }

  return result;
}

function normalizeDefaultVariants(
  defaultVariants?: Record<string, boolean | string | undefined>,
): Record<string, string> {
  if (defaultVariants === undefined) {
    return {};
  }

  return recordEntries(defaultVariants).reduce<Record<string, string>>((acc, [key, value]) => {
    if (typeof value === "boolean" || typeof value === "string") {
      setRecordEntry(acc, key, String(value));
    }

    return acc;
  }, {});
}

function expectCompoundVariantEntry<TCss>(
  entry: LooseCompoundVariant<TCss>,
  componentName: "recipe" | "slotRecipe",
  index: number,
  allowedAxes: ReadonlySet<string>,
): {
  readonly css: TCss;
  readonly matches: Record<string, string>;
} {
  if (!Object.hasOwn(entry, "css") || entry.css === undefined) {
    throw new Error(`dx-styles ${componentName}() compound variant #${index} requires a css field.`);
  }

  const matches = Object.entries(entry).reduce<Record<string, string>>((acc, [key, value]) => {
    if (key === "css") {
      return acc;
    }

    if (!allowedAxes.has(key)) {
      throw new Error(
        `dx-styles ${componentName}() compound variant #${index} references unknown variant axis "${key}".`,
      );
    }

    if (typeof value !== "boolean" && typeof value !== "string") {
      throw new Error(
        `dx-styles ${componentName}() compound variant #${index} requires string or boolean match values.`,
      );
    }

    setRecordEntry(acc, key, String(value));
    return acc;
  }, {});

  return {
    css: entry.css,
    matches,
  };
}

/** What `variantAttributes()` reads of a recipe or a slot recipe. */
export function readVariantAttributes(
  recipe: object,
): Required<Pick<RuntimeRecipeDefinition, "defaultVariants" | "variantAttributes">> {
  const carrier = recipe as {
    readonly [RECIPE_DEFINITION_KEY]?: RuntimeRecipeDefinition;
    readonly [SLOT_RECIPE_DEFINITION_KEY]?: RuntimeSlotRecipeDefinition;
  };
  const definition = carrier[RECIPE_DEFINITION_KEY] ?? carrier[SLOT_RECIPE_DEFINITION_KEY];

  if (definition === undefined) {
    throw new Error("dx-styles variantAttributes() requires a dx-styles recipe.");
  }

  const { defaultVariants, variantAttributes } = definition;

  if (variantAttributes === undefined) {
    throw new Error(
      "dx-styles variantAttributes() got a recipe that does not declare them. Add variantAttributes to its config.",
    );
  }

  return { defaultVariants, variantAttributes };
}

export function compileRuntimeRecipeDefinition<TVariants extends VariantDefinitions>(
  config: RecipeConfig<TVariants>,
): RuntimeRecipeDefinition {
  const { attributes, partClassName } = readRecipePart(config);
  const variants: VariantDefinitions = config.variants === undefined ? {} : { ...config.variants };
  const variantOrder = Object.keys(variants);
  checkStylePart("recipe() base", config.base);

  const definition = {
    ...attributes,
    baseClassName: cx(partClassName, toOptionalClassName(config.base)),
    compoundVariants: (config.compoundVariants ?? []).map((entry, index) => {
      const { css: style, matches } = expectCompoundVariantEntry(
        entry,
        "recipe",
        index,
        new Set(variantOrder),
      );
      checkStylePart(`recipe() compound variant #${index}`, style);

      return {
        className: css(style),
        matches,
      };
    }),
    defaultVariants:
      config.defaultVariants === undefined
        ? {}
        : normalizeDefaultVariants({ ...config.defaultVariants }),
    variantOrder,
    variants: variantOrder.reduce<Record<string, Record<string, string>>>((acc, axis) => {
      const axisValues = variants[axis];
      const nextAxisValues = recordEntries(axisValues).reduce<Record<string, string>>(
        (axisAcc, [value, style]) => {
          checkStylePart(`recipe() variant "${axis}.${value}"`, style);
          setRecordEntry(axisAcc, value, css(style));
          return axisAcc;
        },
        {},
      );

      setRecordEntry(acc, axis, nextAxisValues);
      return acc;
    }, {}),
  };

  // `css()` of a test composes what the recipe returns, and stops at a class that it does not know.
  if (partClassName !== undefined) {
    addHandleClassName(runtimeHandleClassNames, partClassName);
  }

  return definition;
}

export function compileRuntimeSlotRecipeDefinition<
  TSlot extends string,
  TVariants extends SlotVariantDefinitions<TSlot>,
>(
  config: Omit<SlotRecipeConfig<TSlot, TVariants>, "slots">,
): RuntimeSlotRecipeDefinition<TSlot> {
  const { attributes, partClassNames, slots: names } = readRecipeSlots(config);
  const slots = names as readonly TSlot[];
  const variants: SlotVariantDefinitions<TSlot> =
    config.variants === undefined ? {} : { ...config.variants };
  const variantOrder = Object.keys(variants);

  const definition = {
    ...attributes,
    baseClassNames: createSlotClassRecord(slots, config.base, "base", "base", partClassNames),
    compoundVariants: (config.compoundVariants ?? []).map((entry, index) => {
      const { css: styles, matches } = expectCompoundVariantEntry(
        entry,
        "slotRecipe",
        index,
        new Set(variantOrder),
      );

      return {
        classNames: createSlotClassRecord(
          slots,
          styles,
          `compound variant #${index}`,
          `compound variant #${index} css`,
        ),
        matches,
      };
    }),
    defaultVariants:
      config.defaultVariants === undefined
        ? {}
        : normalizeDefaultVariants({ ...config.defaultVariants }),
    slots,
    variantOrder,
    variants: variantOrder.reduce<Record<string, Record<string, Record<TSlot, string>>>>(
      (acc, axis) => {
        const axisValues = variants[axis];
        const nextAxisValues = recordEntries(axisValues).reduce<
          Record<string, Record<TSlot, string>>
        >((axisAcc, [value, styles]) => {
          setRecordEntry(
            axisAcc,
            value,
            createSlotClassRecord(slots, styles, `variant "${axis}.${value}"`),
          );
          return axisAcc;
        }, {});

        setRecordEntry(acc, axis, nextAxisValues);
        return acc;
      },
      {},
    ),
  };

  partClassNames?.forEach((className) => {
    addHandleClassName(runtimeHandleClassNames, className);
  });

  return definition;
}
