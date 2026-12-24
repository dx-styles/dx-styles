import {
  buildContract,
  cloneStyleObject,
  type ContractObject,
  createRuntimeClassName,
  createStyleHandleRegistry,
  DX_STYLES_DESCRIPTOR_KEY,
  type StyleObject,
} from "./style-primitives.js";
import { type BlockData, buildExtension, buildParts } from "./src/parts-core.js";
import { buildTheme, buildThemeClassName, readThemeOptions } from "./src/theme-core.js";

interface PreevalMetadata {
  readonly className: string;
  readonly extends: null;
}

interface PreevalCssValue {
  readonly [DX_STYLES_DESCRIPTOR_KEY]: {
    readonly className: string;
    readonly classNameRefs: readonly string[];
    readonly kind: "css";
    readonly style: StyleObject;
  };
  readonly __wyw_meta: PreevalMetadata;
}

interface PreevalThemeValue {
  readonly [DX_STYLES_DESCRIPTOR_KEY]: {
    readonly assignments: Record<string, number | string>;
    readonly className: string;
    readonly kind: "theme";
  };
  readonly __wyw_meta: PreevalMetadata;
}

const preevalStyleHandleRegistry = createStyleHandleRegistry();

export function preevalCss(...parts: readonly unknown[]): PreevalCssValue {
  const classNameRefs = preevalStyleHandleRegistry.collectStyleHandleClassNames(parts);
  const style = preevalStyleHandleRegistry.normalizeStyleParts(parts);
  const className = createRuntimeClassName("dxs", style);
  preevalStyleHandleRegistry.registerStyle(className, cloneStyleObject(style));

  return {
    [DX_STYLES_DESCRIPTOR_KEY]: {
      className,
      classNameRefs,
      kind: "css",
      style,
    },
    __wyw_meta: {
      className,
      extends: null,
    },
  };
}

/**
 * While a build runs the code, a recipe has no definition, which holds its classes and
 * which some calls read by this symbol. They get the reason here, so that a page does not
 * load it.
 */
function withoutDefinition<T extends object>(recipe: T, kind: "recipe" | "slotRecipe"): T {
  return Object.defineProperty(recipe, Symbol.for(`dx-styles.${kind}Definition`), {
    get() {
      throw new Error(
        `dx-styles ${kind}() has no classes yet while a build runs the code of its package. Put the call that reads the recipe, such as splitRecipeProps(), into a function, such as the component. To share a style with css(), declare it with css() and pass it to both.`,
      );
    },
  });
}

export function preevalRecipe(config: unknown): {
  readonly [DX_STYLES_DESCRIPTOR_KEY]: { readonly config: unknown; readonly kind: "recipe" };
} {
  return withoutDefinition(
    {
      [DX_STYLES_DESCRIPTOR_KEY]: {
        config,
        kind: "recipe",
      },
    },
    "recipe",
  );
}

export function preevalSlotRecipe(config: unknown): {
  readonly [DX_STYLES_DESCRIPTOR_KEY]: { readonly config: unknown; readonly kind: "slotRecipe" };
} {
  return withoutDefinition(
    {
      [DX_STYLES_DESCRIPTOR_KEY]: {
        config,
        kind: "slotRecipe",
      },
    },
    "slotRecipe",
  );
}

/** The sublayer is not checked here: the processor knows what the build declares. */
export function preevalCreateTheme(
  contract: unknown,
  values: unknown,
  options?: unknown,
): PreevalThemeValue {
  const rules = readThemeOptions("createTheme", options);
  const theme = buildTheme(contract, values, rules);
  const className = buildThemeClassName(theme, rules);

  return {
    [DX_STYLES_DESCRIPTOR_KEY]: {
      assignments: theme.assignments,
      className,
      kind: "theme",
    },
    __wyw_meta: {
      className,
      extends: null,
    },
  };
}

/** Checks nothing: the build of the module that holds the call does. */
export function preevalCreateGlobalTheme(_selector: unknown, contract: unknown): unknown {
  return contract;
}

export function preevalCreateTokenContract(
  shape: unknown,
  options: unknown,
): ContractObject {
  return buildContract(shape, options).contract;
}

export function preevalDefineParts(block: unknown, parts: unknown, options?: unknown): BlockData {
  return buildParts(block, parts, options);
}

export function preevalExtendParts(base: unknown, parts: unknown, options?: unknown): BlockData {
  return buildExtension(base, parts, options);
}
