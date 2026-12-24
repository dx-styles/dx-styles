import {
  assignVars as assignVarsRuntime,
  attachRuntimeRecipeDefinition,
  attachRuntimeSlotRecipeDefinition,
  compileRuntimeRecipeDefinition,
  compileRuntimeSlotRecipeDefinition,
  createCssDescriptor,
  createRecipeStyleHandles as createRecipeStyleHandlesRuntime,
  createSlotRecipeStyleHandles as createSlotRecipeStyleHandlesRuntime,
  createStyleHandle as createStyleHandleRuntime,
  createTheme as createThemeRuntime,
  createTokenContract as createTokenContractRuntime,
  css as cssRuntime,
  cx,
  DX_STYLES_DESCRIPTOR_KEY,
  keyframes as keyframesRuntime,
  splitRecipeProps as splitRecipePropsRuntime,
  splitSlotRecipeProps as splitSlotRecipePropsRuntime,
  toCssClassName,
} from "./internal.js";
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
  SplitRecipePropsResult,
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
  createRuntimeRecipe,
  createRuntimeSlotRecipe,
} from "./runtime/index.js";

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return false;
  }

  const prototype = Reflect.getPrototypeOf(value);
  return prototype === null || Reflect.getPrototypeOf(prototype) === null;
}

function readDescriptorStyle(value: unknown): null | Record<string, unknown> {
  if (!isPlainObject(value)) {
    return null;
  }

  const descriptor = Reflect.get(value, DX_STYLES_DESCRIPTOR_KEY);

  if (!isPlainObject(descriptor)) {
    return null;
  }

  const style = Reflect.get(descriptor, "style");

  return isPlainObject(style) ? style : null;
}

export function css(...parts: StylePart[]): CssClassName {
  return cssRuntime(...parts);
}

export function keyframes(frames: KeyframesConfig): KeyframesName {
  return keyframesRuntime(frames);
}

export { cx };
export const cxTest = cx;
export type {
  AnyPart,
  Block,
  BlockMeta,
  ContractLeaf,
  ContractObject,
  ContractShape,
  ContractValues,
  CssEmptyValue,
  CssValue,
  CssVar,
  Extension,
  ExtensionMeta,
  GlobalThemeOptions,
  Part,
  PartialContractValues,
  PartialThemeValuesOf,
  PartialValuesOf,
  PartSpec,
  PartSpecs,
  Stability,
  StateEntry,
  StateSelectors,
  StateVocabulary,
  ThemeAtRules,
  ThemeExtra,
  ThemeOptions,
  ThemeProperties,
  ThemeValuesOf,
  TokenContract,
  TokenContractOptions,
  VarAssignments,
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
export type { CascadeProblem, CascadeReport, CheckCascadeOptions } from "./diagnostics.js";
export type { CascadeOptions, DxStylesProcessorOptions } from "./wyw-options.js";
export { type VariantAttributes, variantAttributes } from "./variants.js";
export { dxStylesProcessors } from "./wyw-options.js";

export function recipe<TVariants extends VariantDefinitions>(
  config: RecipeConfig<TVariants>,
): Recipe<TVariants> {
  const definition = compileRuntimeRecipeDefinition(config);
  const runtimeRecipe = createRuntimeRecipe(definition);

  const testRecipe = (selection?: VariantSelection<TVariants>) => {
    const runtimeSelection: Record<string, boolean | string | undefined> | undefined =
      selection === undefined ? undefined : { ...selection };

    return runtimeRecipe(runtimeSelection);
  };

  return attachRuntimeRecipeDefinition(testRecipe, definition);
}

export function slotRecipe<
  TSlot extends string = never,
  TVariants extends SlotVariantDefinitions<TSlot | PartKey<TParts>> = SlotVariantDefinitions<TSlot> &
    SlotVariantDefinitions<never>,
  TParts extends { readonly $block: object } = { readonly $block: object },
>(
  config: SlotRecipeArgument<TSlot, TVariants, TParts>,
): SlotRecipe<TSlot | PartKey<TParts>, TVariants> {
  const definition = compileRuntimeSlotRecipeDefinition(config);
  const runtimeSlotRecipe = createRuntimeSlotRecipe(definition);

  const testSlotRecipe = (selection?: SlotVariantSelection<TVariants>) => {
    const runtimeSelection: Record<string, boolean | string | undefined> | undefined =
      selection === undefined ? undefined : { ...selection };

    return runtimeSlotRecipe(runtimeSelection);
  };

  return attachRuntimeSlotRecipeDefinition(testSlotRecipe, definition);
}

export function splitRecipeProps<TVariants extends VariantDefinitions, TProps extends object>(
  recipeValue: Recipe<TVariants>,
  props: TProps & VariantSelection<NoInfer<TVariants>>,
): SplitRecipePropsResult<VariantSelection<TVariants>, TProps> {
  return splitRecipePropsRuntime(recipeValue, props);
}

export function splitSlotRecipeProps<
  TSlot extends string,
  TVariants extends SlotVariantDefinitions<TSlot>,
  TProps extends object,
>(
  recipeValue: SlotRecipe<TSlot, TVariants>,
  props: TProps & SlotVariantSelection<NoInfer<TVariants>>,
): SplitRecipePropsResult<SlotVariantSelection<TVariants>, TProps> {
  return splitSlotRecipePropsRuntime(recipeValue, props);
}

export function createStyleHandle(className: string): StyleHandle {
  return createStyleHandleRuntime(className);
}

export function createRecipeStyleHandles<TVariants extends VariantDefinitions>(
  recipeValue: Recipe<TVariants>,
): RecipeStyleHandles {
  return createRecipeStyleHandlesRuntime(recipeValue);
}

export function createSlotRecipeStyleHandles<
  TSlot extends string,
  TVariants extends SlotVariantDefinitions<TSlot>,
>(recipeValue: SlotRecipe<TSlot, TVariants>): SlotRecipeStyleHandles {
  return createSlotRecipeStyleHandlesRuntime(recipeValue);
}

export function createTokenContract<const TShape extends ContractShape>(
  shape: TShape,
  options: TokenContractOptions,
): TokenContract<TShape> {
  return createTokenContractRuntime(shape, options);
}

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

export function resolveStyle(classNames: string): null | Record<string, unknown> {
  return readDescriptorStyle(createCssDescriptor(toCssClassName(classNames)));
}
