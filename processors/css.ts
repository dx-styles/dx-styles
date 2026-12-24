import type { TailProcessorParams, ValueCache } from "@wyw-in-js/processor-utils";
import type { ExpressionValue } from "@wyw-in-js/shared";

import {
  assertDxStylesOptions,
  assertNotAtomShapedClassName,
  BaseProcessor,
  checkAtomicStyleOrder,
  checkStylePart,
  checkWritingMode,
  collectComposeRefs,
  collectDependencies,
  collectStyleHandleClassNames,
  composeClassNames,
  createAtomicStylePart,
  createCssArtifact,
  createExplainArtifact,
  createImportedPreevalCallNode,
  createPreevalCallNode,
  createRuntimeClassName,
  getCallExpressions,
  normalizeStyleParts,
  readOutputModel,
  registerExtractedStyle,
  resolveExpressionValue,
  ruleForSelector,
  shouldEmitLocalStyleRule,
  shouldMinifyClassNames,
  toCascadeCSSStyle,
} from "./shared.js";

export default class CssProcessor extends BaseProcessor {
  private readonly expressions: readonly ExpressionValue[];

  private resolvedStyle: ReturnType<typeof normalizeStyleParts>;

  private runtimeClassName: string;

  constructor(
    params: ConstructorParameters<typeof BaseProcessor>[0],
    ...args: TailProcessorParams
  ) {
    super([params[0]], ...args);
    this.expressions = getCallExpressions(params);
    collectDependencies(this, this.expressions);
    this.resolvedStyle = {};
    this.runtimeClassName = this.className;
  }

  get asSelector(): string {
    return `.${this.className}`;
  }

  get value(): ReturnType<BaseProcessor["astService"]["callExpression"]> {
    return createPreevalCallNode(
      this.astService,
      this.astService.identifier("preevalCss"),
      this.expressions,
    );
  }

  build(values: ValueCache): void {
    assertDxStylesOptions(this.options, this.context);
    assertNotAtomShapedClassName(this.className);
    const resolvedParts = this.expressions.map((expression) =>
      resolveExpressionValue(expression, values),
    );
    resolvedParts.forEach((part) => {
      checkStylePart(this, part, "css()");
    });
    const composeRefs = collectComposeRefs(resolvedParts);

    checkWritingMode(this.context, [
      { place: `css() "${this.displayName}"`, style: normalizeStyleParts(resolvedParts) },
    ]);

    if (readOutputModel(this.options) === "atomic") {
      this.buildAtomic(resolvedParts, composeRefs);
      return;
    }

    const styleHandleClassNames = collectStyleHandleClassNames(resolvedParts);
    this.resolvedStyle = normalizeStyleParts(resolvedParts);
    const shouldEmitLocalRule = shouldEmitLocalStyleRule(this.resolvedStyle, styleHandleClassNames);
    this.runtimeClassName = composeClassNames(
      ...styleHandleClassNames,
      shouldEmitLocalRule ? this.className : undefined,
    );
    registerExtractedStyle(this.className, this.resolvedStyle);
    if (shouldEmitLocalRule) {
      this.artifacts.push(
        createCssArtifact(
          this.options,
          this.context,
          ruleForSelector(
            this.className,
            this.displayName,
            toCascadeCSSStyle(this.options, this.context, this.resolvedStyle, `css() "${this.displayName}"`),
            this.location,
          ),
          "components",
        ),
      );
    }
    this.artifacts.push(
      createExplainArtifact([
        {
          className: this.className,
          composeRefs,
          kind: "css",
          node: "style",
          preevalClassName: createRuntimeClassName("dxs", this.resolvedStyle),
        },
      ]),
    );
  }

  private buildAtomic(resolvedParts: readonly unknown[], composeRefs: readonly string[]): void {
    const part = createAtomicStylePart({
      className: this.className,
      context: this.context,
      displayName: this.displayName,
      location: this.location,
      minify: shouldMinifyClassNames(this.options),
      parts: resolvedParts,
      place: `css() "${this.displayName}"`,
    });
    checkAtomicStyleOrder(this.context, part.cascadeParts);
    this.resolvedStyle = normalizeStyleParts(resolvedParts);
    this.runtimeClassName = part.className;
    registerExtractedStyle(this.className, this.resolvedStyle);
    this.artifacts.push(createCssArtifact(this.options, this.context, part.rules, "components"));
    this.artifacts.push(
      createExplainArtifact([
        {
          atoms: part.atoms,
          className: this.className,
          composeRefs: [...composeRefs],
          kind: "css",
          node: "style",
          preevalClassName: createRuntimeClassName("dxs", this.resolvedStyle),
        },
      ]),
    );
  }

  doEvaltimeReplacement(): void {
    this.replacer(
      () => createImportedPreevalCallNode(this.astService, "preevalCss", this.expressions),
      false,
    );
  }

  doRuntimeReplacement(): void {
    this.replacer(this.astService.stringLiteral(this.runtimeClassName), false);
  }
}
