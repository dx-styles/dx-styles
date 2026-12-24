import type { TailProcessorParams, ValueCache } from "@wyw-in-js/processor-utils";
import type { ExpressionValue } from "@wyw-in-js/shared";

import { assertSelector } from "../src/theme-core.js";
import { describeTheme, readTheme } from "./createTheme.js";
import {
  assertDxStylesOptions,
  BaseProcessor,
  collectDependencies,
  createCssArtifact,
  createExplainArtifact,
  createManifestArtifact,
  getCallExpressions,
  resolveExpressionValue,
  writesMetadata,
} from "./shared.js";

// A name with members of literal keys: `tokens`, `kit.space[2]`, `kit["a-b"]`.
const NAME_CHAIN =
  /^[\p{ID_Start}$_][\p{ID_Continue}$]*(?:\s*(?:\.\s*[\p{ID_Start}$_][\p{ID_Continue}$]*|\[\s*(?:\d+|"[^"\\]*"|'[^'\\]*')\s*\]))*$/u;

/**
 * `createGlobalTheme()` writes the rule of a theme on a selector and returns its
 * contract, so both phases replace the call by the text of its second argument.
 */
export default class CreateGlobalThemeProcessor extends BaseProcessor {
  private readonly contract: string;

  private readonly expressions: readonly ExpressionValue[];

  constructor(
    params: ConstructorParameters<typeof BaseProcessor>[0],
    ...args: TailProcessorParams
  ) {
    super([params[0]], ...args);
    this.expressions = getCallExpressions(params);
    this.contract = this.expressions[1]?.source ?? "undefined";

    // Checked before WyW evaluates a call in the place of the contract: that call
    // would take an argument of this one, and fail with a message about it.
    if (!NAME_CHAIN.test(this.contract)) {
      throw new Error(
        `dx-styles createGlobalTheme() got the contract \`${this.contract}\`. The build replaces the call by its contract, so bind it to a constant first, and write the name of the constant.`,
      );
    }

    collectDependencies(this, this.expressions);
  }

  get asSelector(): string {
    return `.${this.className}`;
  }

  get value(): ReturnType<BaseProcessor["astService"]["identifier"]> {
    return this.astService.identifier(this.contract);
  }

  build(values: ValueCache): void {
    assertDxStylesOptions(this.options, this.context);
    const [selectorExpression, ...expressions] = this.expressions;
    const { cssText, definition, rules, variables } = readTheme(
      "createGlobalTheme",
      this.options,
      expressions,
      values,
    );
    const selector = resolveExpressionValue(selectorExpression, values);
    assertSelector(selector);
    const { sublayer = "tokens" } = rules;

    // WyW keeps one rule for each key of a file. The comment gives each call its
    // own key; stylis takes it out.
    const ruleKey = `${selector}/*dx-g-${this.slug}*/`;
    this.artifacts.push(
      createCssArtifact(
        this.options,
        this.context,
        {
          [ruleKey]: {
            className: ruleKey,
            cssText,
            displayName: this.displayName,
            start: this.location?.start,
          },
        },
        sublayer,
      ),
    );
    this.artifacts.push(
      createExplainArtifact([
        {
          className: selector,
          composeRefs: [],
          kind: "theme",
          node: "global",
          ruleKey,
          variables,
        },
      ]),
    );

    if (writesMetadata(this.options)) {
      this.artifacts.push(
        createManifestArtifact(describeTheme({ selector }, definition, sublayer, this.options)),
      );
    }
  }

  doEvaltimeReplacement(): void {
    this.replacer(this.value, false);
  }

  doRuntimeReplacement(): void {
    this.replacer(this.value, false);
  }
}
