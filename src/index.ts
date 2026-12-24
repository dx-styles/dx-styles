import type {
  ContractObject,
  ContractShape,
  ContractValues,
  CssClassName,
  KeyframesConfig,
  KeyframesName,
  PartialContractValues,
  PartialThemeValuesOf,
  PartialValuesOf,
  PartKey,
  Recipe,
  RecipeConfig,
  RecipeStyleHandles,
  SlotRecipe,
  SlotRecipeArgument,
  SlotRecipeStyleHandles,
  SlotVariantDefinitions,
  SlotVariantSelection,
  StyleHandle,
  StylePart,
  ThemeOptions,
  ThemeValuesOf,
  TokenContract,
  TokenContractOptions,
  VarAssignments,
  VariantDefinitions,
  VariantSelection,
} from "./internal.js";
import {
  assignVars as assignVarsRuntime,
  compileRuntimeRecipeDefinition,
  compileRuntimeSlotRecipeDefinition,
  createRecipeStyleHandles as createRecipeStyleHandlesRuntime,
  createSlotRecipeStyleHandles as createSlotRecipeStyleHandlesRuntime,
  createStyleHandle as createStyleHandleRuntime,
  createTheme as createThemeRuntime,
  createTokenContract as createTokenContractRuntime,
  css as cssRuntime,
  cx,
  keyframes as keyframesRuntime,
  splitRecipeProps as splitRecipePropsRuntime,
  splitSlotRecipeProps as splitSlotRecipePropsRuntime,
} from "./internal.js";
import {
  createRuntimeRecipe,
  createRuntimeSlotRecipe,
} from "./runtime/index.js";

export type { CascadeProblem, CascadeReport, CheckCascadeOptions } from "./diagnostics.js";
export type { CascadeOptions, DxStylesProcessorOptions } from "./wyw-options.js";
export { type VariantAttributes, variantAttributes } from "./variants.js";
export { dxStylesProcessors } from "./wyw-options.js";
export type {
  AnyPart,
  Block,
  BlockMeta,
  ContractLeaf,
  ContractObject,
  ContractShape,
  ContractValues,
  CssClassName,
  CssEmptyValue,
  CssValue,
  CssVar,
  Extension,
  ExtensionMeta,
  GlobalThemeOptions,
  KeyframeFrame,
  KeyframesConfig,
  KeyframesName,
  Part,
  PartialContractValues,
  PartialThemeValuesOf,
  PartialValuesOf,
  PartSpec,
  PartSpecs,
  Recipe,
  RecipeConfig,
  RecipeStyleHandles,
  RecipeVariantProps,
  SlotRecipe,
  SlotRecipeConfig,
  SlotRecipeStyleHandles,
  SlotVariantDefinitions,
  SlotVariantSelection,
  Stability,
  StateEntry,
  StateSelectors,
  StateVocabulary,
  StyleHandle,
  StyleObject,
  StylePart,
  ThemeAtRules,
  ThemeExtra,
  ThemeOptions,
  ThemeProperties,
  ThemeValuesOf,
  TokenContract,
  TokenContractOptions,
  VarAssignments,
  VariantDefinitions,
  VariantSelection,
} from "./internal.js";
export {
  createGlobalTheme,
  createVar,
  defineParts,
  emptyValue,
  extendParts,
  fallbackVar,
  parseVarRef,
  setVar,
  varName,
} from "./internal.js";

/**
 * Composes statically analyzable style parts into a deterministic class name.
 */
export function css(...parts: StylePart[]): CssClassName {
  return cssRuntime(...parts);
}

/**
 * Declares a shareable @keyframes animation and returns its deterministic name.
 *
 * The name is a plain string value: use it as `animationName` or inside an
 * `animation` shorthand, across files, recipes, and theme values.
 */
export function keyframes(frames: KeyframesConfig): KeyframesName {
  return keyframesRuntime(frames);
}

/**
 * Defines a variant-driven runtime selector over statically compiled class groups.
 * With `part`, the class of that part of a component stands before them.
 */
export function recipe<TVariants extends VariantDefinitions>(
  config: RecipeConfig<TVariants>,
): Recipe<TVariants> {
  return createRuntimeRecipe(compileRuntimeRecipeDefinition(config)) as Recipe<TVariants>;
}

/**
 * Defines a slot-based variant selector over statically compiled class groups.
 * With `parts`, each part of a block is a slot, and its class stands before them.
 */
// The default of `TVariants` checks the variants of `slotRecipe<"root">(…)`. TypeScript takes it
// only with `SlotVariantDefinitions<never>`, since `TParts` may add slots to the constraint.
export function slotRecipe<
  TSlot extends string = never,
  TVariants extends SlotVariantDefinitions<TSlot | PartKey<TParts>> = SlotVariantDefinitions<TSlot> &
    SlotVariantDefinitions<never>,
  TParts extends { readonly $block: object } = { readonly $block: object },
>(
  config: SlotRecipeArgument<TSlot, TVariants, TParts>,
): SlotRecipe<TSlot | PartKey<TParts>, TVariants> {
  return createRuntimeSlotRecipe(compileRuntimeSlotRecipeDefinition(config)) as SlotRecipe<
    TSlot | PartKey<TParts>,
    TVariants
  >;
}

/**
 * Composes arbitrary class name inputs into a stable deduplicated string.
 */
export { cx };

/**
 * Splits recipe variant selections from the remaining component props.
 */
export function splitRecipeProps<TVariants extends VariantDefinitions, TProps extends object>(
  recipeValue: Recipe<TVariants>,
  props: TProps & VariantSelection<NoInfer<TVariants>>,
): {
  readonly otherProps: Omit<TProps, keyof VariantSelection<TVariants>>;
  readonly variantProps: VariantSelection<TVariants>;
} {
  return splitRecipePropsRuntime(recipeValue, props);
}

/**
 * Splits slot recipe variant selections from the remaining component props.
 */
export function splitSlotRecipeProps<
  TSlot extends string,
  TVariants extends SlotVariantDefinitions<TSlot>,
  TProps extends object,
>(
  recipeValue: SlotRecipe<TSlot, TVariants>,
  props: TProps & SlotVariantSelection<NoInfer<TVariants>>,
): {
  readonly otherProps: Omit<TProps, keyof SlotVariantSelection<TVariants>>;
  readonly variantProps: SlotVariantSelection<TVariants>;
} {
  return splitSlotRecipePropsRuntime(recipeValue, props);
}

/**
 * Creates a serializable style handle for public component extension entrypoints.
 *
 * Handles are accepted by `css(...)` as symbolic class references. The enumerable descriptor on
 * the handle is reserved for static extraction and must not be read or persisted by consumers.
 */
export function createStyleHandle(className: string): StyleHandle {
  return createStyleHandleRuntime(className);
}

/**
 * Creates public handles for a recipe root and variant classes.
 */
export function createRecipeStyleHandles<TVariants extends VariantDefinitions>(
  recipeValue: Recipe<TVariants>,
): RecipeStyleHandles {
  return createRecipeStyleHandlesRuntime(recipeValue);
}

/**
 * Creates public handles for a slot recipe base slots and variant classes.
 */
export function createSlotRecipeStyleHandles<
  TSlot extends string,
  TVariants extends SlotVariantDefinitions<TSlot>,
>(recipeValue: SlotRecipe<TSlot, TVariants>): SlotRecipeStyleHandles {
  return createSlotRecipeStyleHandlesRuntime(recipeValue);
}

/**
 * Creates a token contract backed by CSS custom properties using an explicit stable prefix.
 */
export function createTokenContract<const TShape extends ContractShape>(
  shape: TShape,
  options: TokenContractOptions,
): TokenContract<TShape> {
  return createTokenContractRuntime(shape, options);
}

// The order of the forms of createTheme(): TypeScript 7 explains an error by the
// last form that takes the number of arguments of the call. That is the partial
// form for a call with options, so that the message names a wrong key of a partial
// theme, and the form of 1.x for a call without them.

/**
 * Creates a theme class for a token contract: a rule that gives values to its
 * leaves, and returns the class name of the rule.
 *
 * A theme gives a value to every leaf without a default, or to some leaves with
 * `partial: true`. The build needs the values, so a call stands at the top of a
 * module, not in a function that takes them as parameters.
 */
export function createTheme<const TContract extends object>(
  contract: TContract & ContractObject,
  values: ThemeValuesOf<TContract>,
  options?: ThemeOptions,
): string;
export function createTheme<TShape extends ContractShape>(
  contract: TokenContract<TShape>,
  values: ContractValues<TShape>,
  options: undefined | (ThemeOptions & { readonly partial?: undefined }),
): string;
export function createTheme<const TContract extends object>(
  contract: TContract & ContractObject,
  values: PartialThemeValuesOf<TContract>,
  options: ThemeOptions & { readonly partial: true },
): string;
export function createTheme<TShape extends ContractShape>(
  contract: TokenContract<TShape>,
  values: ContractValues<TShape>,
): string;
export function createTheme(contract: object, values: object, options?: ThemeOptions): string {
  return createThemeRuntime(contract, values, options);
}

/**
 * Assigns runtime values to a token contract without generating new CSS rules.
 */
export function assignVars<const TContract extends object>(
  contract: TContract & ContractObject,
  values: PartialValuesOf<TContract>,
): VarAssignments;
export function assignVars<TShape extends ContractShape>(
  contract: TokenContract<TShape>,
  values: PartialContractValues<TShape>,
): VarAssignments;
export function assignVars(contract: object, values: object): VarAssignments {
  return assignVarsRuntime(contract, values);
}
