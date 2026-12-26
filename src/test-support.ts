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
  isKnownClassName,
  keyframes as keyframesRuntime,
  splitRecipeProps as splitRecipePropsRuntime,
  splitSlotRecipeProps as splitSlotRecipePropsRuntime,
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
  RecipeArgument,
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
// Every type of the root, also one that it gets later. The values are the exports by name.
export type * from "./index.js";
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
export { variantAttributes } from "./variants.js";
export { dxStylesProcessors } from "./wyw-options.js";

export function recipe<TVariants extends VariantDefinitions = Record<never, never>>(
  config: RecipeArgument<TVariants>,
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
  TVariants extends SlotVariantDefinitions<TSlot | PartKey<TParts>> = Record<never, never>,
  TParts extends { readonly $block: object } = { readonly $block: object },
>(
  config: SlotRecipeArgument<TSlot, TVariants, TParts>,
): SlotRecipe<NoInfer<TSlot | PartKey<TParts>>, TVariants> {
  const definition = compileRuntimeSlotRecipeDefinition(config);
  const runtimeSlotRecipe = createRuntimeSlotRecipe(definition);

  const testSlotRecipe = (selection?: SlotVariantSelection<TVariants>) => {
    const runtimeSelection: Record<string, boolean | string | undefined> | undefined =
      selection === undefined ? undefined : { ...selection };

    return runtimeSlotRecipe(runtimeSelection);
  };

  return attachRuntimeSlotRecipeDefinition(testSlotRecipe, definition);
}

/**
 * `TSelection`, with a second form that keeps the literal types of the other props: from the
 * property `type: "button"`, TypeScript would infer `type: string`. A helper over any recipe
 * needs the first form. Not exported: the declarations of a library then write it out, and
 * need no name from here.
 */
type SelectionProps<TSelection> =
  | TSelection
  | { [TAxis in keyof TSelection]?: TSelection[TAxis] | (TSelection[TAxis] & (TAxis | boolean)) };

export function splitRecipeProps<TSelection extends object, TProps extends object>(
  recipeValue: (selection?: TSelection) => string,
  props: TProps & SelectionProps<NoInfer<TSelection>>,
): SplitRecipePropsResult<TSelection, TProps> {
  return splitRecipePropsRuntime<TSelection, TProps>(recipeValue, props);
}

export function splitSlotRecipeProps<TSelection extends object, TProps extends object>(
  recipeValue: (selection?: TSelection) => Record<string, string>,
  props: TProps & SelectionProps<NoInfer<TSelection>>,
): SplitRecipePropsResult<TSelection, TProps> {
  return splitSlotRecipePropsRuntime<TSelection, TProps>(recipeValue, props);
}

export function createStyleHandle(className: string): StyleHandle {
  return createStyleHandleRuntime(className);
}

export function createRecipeStyleHandles<TSelection = Record<string, string>>(
  recipeValue: (selection?: TSelection) => string,
): RecipeStyleHandles<TSelection> {
  return createRecipeStyleHandlesRuntime(recipeValue);
}

export function createSlotRecipeStyleHandles<
  TSlot extends string,
  TSelection = Record<string, string>,
>(
  recipeValue: (selection?: TSelection) => Record<TSlot, string>,
): SlotRecipeStyleHandles<TSlot, TSelection> {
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
  const className = cx(classNames);

  if (className === "") {
    throw new Error(
      "dx-styles resolveStyle() got no class. recipe() and slotRecipe() return an empty string where no style applies.",
    );
  }

  const unknown = className.split(" ").find((token) => !isKnownClassName(token));

  if (unknown !== undefined) {
    throw new Error(
      `dx-styles resolveStyle() does not know the class ${JSON.stringify(unknown)}. It reads the classes that css(), recipe() and slotRecipe() return without the plugin. Take out every other class, such as that of a theme.`,
    );
  }

  return readDescriptorStyle(createCssDescriptor(className as CssClassName));
}
