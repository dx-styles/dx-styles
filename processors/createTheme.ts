import type { TailProcessorParams, ValueCache } from "@wyw-in-js/processor-utils";
import type { ExpressionValue } from "@wyw-in-js/shared";

import {
  buildTheme,
  buildThemeClassName,
  checkSublayerRange,
  readThemeOptions,
  type ThemeDeclarations,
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
  createPreevalCallNode,
  getCallExpressions,
  readCascade,
  resolveExpressionValue,
  ruleForSelector,
} from "./shared.js";

// The named themes of each file: the index of the call and its binding, by name.
// WyW gives every processor of one transform of a file the same context object.
const themesByFile = new WeakMap<object, Map<string, { bindingName: string; index: number }>>();

/** Two themes of a file with one name would write one rule: WyW keeps the last of them. */
function assertOwnThemeName(
  context: object,
  name: string,
  theme: { readonly bindingName: string; readonly index: number },
): void {
  const themes = themesByFile.get(context) ?? new Map<string, typeof theme>();
  themesByFile.set(context, themes);
  const other = themes.get(name);

  if (other !== undefined && other.index !== theme.index) {
    throw new Error(
      `dx-styles createTheme() themes "${other.bindingName}" and "${theme.bindingName}" of one file both have the name ${JSON.stringify(name)}. Give one of them another name.`,
    );
  }

  themes.set(name, theme);
}

/** The custom properties that a theme declares, always or under a condition. */
function listCustomProperties(declarations: ThemeDeclarations): string[] {
  return Object.entries(declarations).flatMap(([key, value]) =>
    typeof value === "object" ? listCustomProperties(value) : key.startsWith("--") ? [key] : [],
  );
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
    const [contractExpression, valueExpression, optionsExpression] = this.expressions;
    const contract = resolveExpressionValue(contractExpression, values);
    const themeValues = resolveExpressionValue(valueExpression, values);
    const rules = readThemeOptions(
      optionsExpression === undefined
        ? undefined
        : resolveExpressionValue(optionsExpression, values),
    );
    this.assertSublayer(rules.sublayer);
    const { assignments, extra } = buildTheme(contract, themeValues, rules);

    if (rules.name === undefined) {
      assertNotAtomShapedClassName(this.className);
    } else {
      assertOwnThemeName(this.context, rules.name, {
        bindingName: this.displayName,
        index: this.idx,
      });
      // WyW reads the class of its metadata from the processor after the build,
      // and declares the field read-only.
      Object.assign(this, { className: rules.name });
    }

    this.artifacts.push(
      createCssArtifact(
        this.options,
        this.context,
        ruleForSelector(
          this.className,
          this.displayName,
          `${toCSS(assignments)}${toCSS(extra)}`,
          this.location,
        ),
        rules.sublayer ?? "themes",
      ),
    );
    this.artifacts.push(
      createExplainArtifact([
        {
          className: this.className,
          composeRefs: [],
          kind: "theme",
          node: "theme",
          preevalClassName: buildThemeClassName({ assignments, extra }, rules),
          variables: [
            ...new Set([...Object.keys(assignments), ...listCustomProperties(extra)]),
          ].sort(),
        },
      ]),
    );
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

  private assertSublayer(sublayer: string | undefined): void {
    if (sublayer === undefined) {
      return;
    }

    const cascade = readCascade(this.options);

    if (cascade === undefined) {
      throw new Error(
        "dx-styles: createTheme() has the option sublayer, which needs the plugin option cascade. Set cascade, or remove sublayer.",
      );
    }

    checkSublayerRange("createTheme", sublayer, cascade.sublayers);
  }
}
