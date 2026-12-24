import type { TailProcessorParams, ValueCache } from "@wyw-in-js/processor-utils";
import type { ExpressionValue } from "@wyw-in-js/shared";

import type { ManifestDeclaration } from "../src/parts-core.js";
import {
  buildTheme,
  buildThemeClassName,
  checkSublayerRange,
  readThemeOptions,
  type ThemeCall,
  type ThemeDeclarations,
  type ThemeDefinition,
  type ThemeRules,
} from "../src/theme-core.js";
import { toCSS } from "./serialization.js";
import {
  assertDxStylesOptions,
  assertNotAtomShapedClassName,
  BaseProcessor,
  collectDependencies,
  createCssArtifact,
  createExplainArtifact,
  createImportedPreevalCallNode,
  createManifestArtifact,
  createPreevalCallNode,
  getCallExpressions,
  readCascade,
  resolveExpressionValue,
  ruleForSelector,
  writesMetadata,
} from "./shared.js";

// The bindings of the named themes of each file, by name. WyW gives every
// processor of one transform of a file the same context object, and builds each
// of them once.
const themesByFile = new WeakMap<object, Map<string, string>>();

/** Two themes of a file with one name would write one rule: WyW keeps the last of them. */
function assertOwnThemeName(context: object, name: string, bindingName: string): void {
  const themes = themesByFile.get(context) ?? new Map<string, string>();
  themesByFile.set(context, themes);
  const other = themes.get(name);

  if (other !== undefined) {
    throw new Error(
      `dx-styles createTheme() themes "${other}" and "${bindingName}" of one file both have the name ${JSON.stringify(name)}. Give one of them another name, or write more for this class with createGlobalTheme(${JSON.stringify(`.${name}`)}, …), under cascade with the option { sublayer: "themes" }.`,
    );
  }

  themes.set(name, bindingName);
}

/** The custom properties that a theme declares, always or under a condition: an empty string declares nothing. */
function listCustomProperties(declarations: ThemeDeclarations): string[] {
  return Object.entries(declarations).flatMap(([key, value]) =>
    typeof value === "object"
      ? listCustomProperties(value)
      : key.startsWith("--") && value !== ""
        ? [key]
        : [],
  );
}

/** A theme of a build, read from the contract, the values and the options of either theme call. */
export interface BuiltTheme {
  readonly cssText: string;
  readonly definition: ThemeDefinition;
  readonly rules: ThemeRules;
  /** The custom properties that the theme declares, sorted. */
  readonly variables: readonly string[];
}

export function readTheme(
  call: ThemeCall,
  pluginOptions: unknown,
  expressions: readonly ExpressionValue[],
  values: ValueCache,
): BuiltTheme {
  const [contract, themeValues, options] = [0, 1, 2].map((index) =>
    resolveExpressionValue(expressions[index], values),
  );
  const rules = readThemeOptions(call, options);

  if (rules.sublayer !== undefined) {
    const cascade = readCascade(pluginOptions);

    if (cascade === undefined) {
      throw new Error(
        `dx-styles: ${call}() has the option sublayer, which needs the plugin option cascade. Set cascade, or remove sublayer.`,
      );
    }

    checkSublayerRange(call, rules.sublayer, cascade.sublayers);
  }

  const definition = buildTheme(contract, themeValues, rules);
  const { assignments, extra } = definition;

  return {
    cssText: `${toCSS(assignments)}${toCSS(extra)}`,
    definition,
    rules,
    variables: [...new Set([assignments, extra].flatMap(listCustomProperties))].sort(),
  };
}

/** What a theme declares on its target. A sublayer and its place are there under `cascade` only. */
export function describeTheme(
  target: { readonly className: string } | { readonly selector: string },
  { assignments, extra }: ThemeDefinition,
  sublayer: string,
  pluginOptions: unknown,
): ManifestDeclaration {
  const place = readCascade(pluginOptions)?.sublayers.indexOf(sublayer);

  return {
    kind: "theme",
    ...target,
    ...(place === undefined ? {} : { place, sublayer }),
    assignments,
    extra,
  };
}

export default class CreateThemeProcessor extends BaseProcessor {
  private readonly expressions: readonly ExpressionValue[];

  constructor(
    params: ConstructorParameters<typeof BaseProcessor>[0],
    ...args: TailProcessorParams
  ) {
    super([params[0]], ...args);
    this.expressions = getCallExpressions(params);
    collectDependencies(this, this.expressions);
  }

  get asSelector(): string {
    return `.${this.className}`;
  }

  get value(): ReturnType<BaseProcessor["astService"]["callExpression"]> {
    return createPreevalCallNode(
      this.astService,
      this.astService.identifier("preevalCreateTheme"),
      this.expressions,
    );
  }

  build(values: ValueCache): void {
    assertDxStylesOptions(this.options, this.context);
    const { cssText, definition, rules, variables } = readTheme(
      "createTheme",
      this.options,
      this.expressions,
      values,
    );

    if (rules.name === undefined) {
      assertNotAtomShapedClassName(this.className);
    } else {
      assertOwnThemeName(this.context, rules.name, this.displayName);
      // WyW reads the class of its metadata from the processor after the build,
      // and declares the field read-only.
      Object.assign(this, { className: rules.name });
    }

    const { sublayer = "themes" } = rules;
    this.artifacts.push(
      createCssArtifact(
        this.options,
        this.context,
        ruleForSelector(this.className, this.displayName, cssText, this.location),
        sublayer,
      ),
    );
    this.artifacts.push(
      createExplainArtifact([
        {
          className: this.className,
          composeRefs: [],
          kind: "theme",
          node: "theme",
          preevalClassName: buildThemeClassName(definition, rules),
          variables,
        },
      ]),
    );

    if (writesMetadata(this.options)) {
      const { className } = this;
      this.artifacts.push(
        createManifestArtifact(describeTheme({ className }, definition, sublayer, this.options)),
      );
    }
  }

  doEvaltimeReplacement(): void {
    this.replacer(
      () => createImportedPreevalCallNode(this.astService, "preevalCreateTheme", this.expressions),
      false,
    );
  }

  doRuntimeReplacement(): void {
    this.replacer(this.astService.stringLiteral(this.className), false);
  }
}
