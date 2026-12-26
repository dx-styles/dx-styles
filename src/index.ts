import type {
  ContractObject,
  ContractShape,
  ContractValues,
  CssClassName,
  CssVar,
  GlobalThemeOptions,
  KeyframesConfig,
  KeyframesName,
  PartialContractValues,
  PartialThemeValuesOf,
  PartialValuesOf,
  PartKey,
  Recipe,
  RecipeArgument,
  RecipeStyleHandles,
  SlotRecipe,
  SlotRecipeArgument,
  SlotRecipeStyleHandles,
  SlotVariantDefinitions,
  StyleHandle,
  StylePart,
  ThemeOptions,
  ThemeValuesOf,
  TokenContract,
  TokenContractOptions,
  VarAssignments,
  VariantDefinitions,
} from "./internal.js";
import {
  assignVars as assignVarsRuntime,
  compileRuntimeRecipeDefinition,
  compileRuntimeSlotRecipeDefinition,
  createGlobalTheme as createGlobalThemeRuntime,
  createRecipeStyleHandles as createRecipeStyleHandlesRuntime,
  createSlotRecipeStyleHandles as createSlotRecipeStyleHandlesRuntime,
  createStyleHandle as createStyleHandleRuntime,
  createTheme as createThemeRuntime,
  createTokenContract as createTokenContractRuntime,
  createVar as createVarRuntime,
  css as cssRuntime,
  cx,
  keyframes as keyframesRuntime,
  splitRecipeProps as splitRecipePropsRuntime,
  splitSlotRecipeProps as splitSlotRecipePropsRuntime,
} from "./internal.js";
import { warnAtRunTime } from "./run-time-warning.js";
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
  warnAtRunTime("css");
  return cssRuntime(...parts);
}

/**
 * Declares a shareable @keyframes animation and returns its deterministic name.
 *
 * The name is a plain string value: use it as `animationName` or inside an
 * `animation` shorthand, across files, recipes, and theme values.
 */
export function keyframes(frames: KeyframesConfig): KeyframesName {
  warnAtRunTime("keyframes");
  return keyframesRuntime(frames);
}

/**
 * Defines a variant-driven runtime selector over statically compiled class groups.
 * With `part`, the class of that part of a component stands before them.
 */
export function recipe<TVariants extends VariantDefinitions = Record<never, never>>(
  config: RecipeArgument<TVariants>,
): Recipe<TVariants> {
  warnAtRunTime("recipe");
  return createRuntimeRecipe(compileRuntimeRecipeDefinition(config)) as Recipe<TVariants>;
}

/**
 * Defines a slot-based variant selector over statically compiled class groups.
 * With `parts`, each part of a block is a slot, and its class stands before them.
 */
// `NoInfer` in the result: `createSlotRecipeStyleHandles(slotRecipe(…))` expects any slots there,
// and TypeScript would infer `string` from that.
export function slotRecipe<
  TSlot extends string = never,
  TVariants extends SlotVariantDefinitions<TSlot | PartKey<TParts>> = Record<never, never>,
  TParts extends { readonly $block: object } = { readonly $block: object },
>(
  config: SlotRecipeArgument<TSlot, TVariants, TParts>,
): SlotRecipe<NoInfer<TSlot | PartKey<TParts>>, TVariants> {
  warnAtRunTime("slotRecipe");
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
 * `TSelection`, with a second form that keeps the literal types of the other props: from the
 * property `type: "button"`, TypeScript would infer `type: string`. A helper over any recipe
 * needs the first form. Not exported: the declarations of a library then write it out, and
 * need no name from here.
 */
type SelectionProps<TSelection> =
  | TSelection
  | { [TAxis in keyof TSelection]?: TSelection[TAxis] | (TSelection[TAxis] & (TAxis | boolean)) };

/**
 * Splits recipe variant selections from the remaining component props.
 */
export function splitRecipeProps<TSelection extends object, TProps extends object>(
  recipeValue: (selection?: TSelection) => string,
  props: TProps & SelectionProps<NoInfer<TSelection>>,
): {
  readonly otherProps: Omit<TProps, keyof TSelection>;
  readonly variantProps: TSelection;
} {
  return splitRecipePropsRuntime<TSelection, TProps>(recipeValue, props);
}

/**
 * Splits slot recipe variant selections from the remaining component props.
 */
export function splitSlotRecipeProps<TSelection extends object, TProps extends object>(
  recipeValue: (selection?: TSelection) => Record<string, string>,
  props: TProps & SelectionProps<NoInfer<TSelection>>,
): {
  readonly otherProps: Omit<TProps, keyof TSelection>;
  readonly variantProps: TSelection;
} {
  return splitSlotRecipePropsRuntime<TSelection, TProps>(recipeValue, props);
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
export function createRecipeStyleHandles<TSelection = Record<string, string>>(
  recipeValue: (selection?: TSelection) => string,
): RecipeStyleHandles<TSelection> {
  return createRecipeStyleHandlesRuntime(recipeValue);
}

/**
 * Creates public handles for a slot recipe base slots and variant classes.
 */
export function createSlotRecipeStyleHandles<
  TSlot extends string,
  TSelection = Record<string, string>,
>(
  recipeValue: (selection?: TSelection) => Record<TSlot, string>,
): SlotRecipeStyleHandles<TSlot, TSelection> {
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
  values: NoInfer<ThemeValuesOf<TContract>>,
  options?: ThemeOptions,
): string;
export function createTheme<TShape extends ContractShape>(
  contract: TokenContract<TShape>,
  values: NoInfer<ContractValues<TShape>>,
  options: undefined | (ThemeOptions & { readonly partial?: undefined }),
): string;
export function createTheme<const TContract extends object>(
  contract: TContract & ContractObject,
  values: NoInfer<PartialThemeValuesOf<TContract>>,
  options: ThemeOptions & { readonly partial: true },
): string;
export function createTheme<TShape extends ContractShape>(
  contract: TokenContract<TShape>,
  values: NoInfer<ContractValues<TShape>>,
): string;
export function createTheme(contract: object, values: object, options?: ThemeOptions): string {
  warnAtRunTime("createTheme");
  return createThemeRuntime(contract, values, options);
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
  values: NoInfer<PartialThemeValuesOf<TContract>>,
  options?: GlobalThemeOptions,
): TContract {
  warnAtRunTime("createGlobalTheme");
  return createGlobalThemeRuntime(selector, contract, values, options);
}

/**
 * Declares a private CSS custom property. This is a dx-styles WyW tag: at build
 * time the call is replaced with a slug-scoped hashed name. The runtime body here
 * is only a fallback for non-extracted paths (e.g. SSR/tests without the plugin).
 */
export function createVar(): CssVar {
  warnAtRunTime("createVar");
  return createVarRuntime();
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
