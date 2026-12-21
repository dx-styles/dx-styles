import type { TailProcessorParams, ValueCache } from "@wyw-in-js/processor-utils";
import type { ExpressionValue } from "@wyw-in-js/shared";

import { expectKeyframesConfig } from "../style-primitives.js";
import { toCSS } from "./serialization.js";
import {
  assertDxStylesOptions,
  BaseProcessor,
  collectDependencies,
  createCssArtifact,
  createExplainArtifact,
  createRuntimeClassName,
  getCallExpressions,
  resolveExpressionValue,
  ruleForKeyframes,
} from "./shared.js";

/**
 * `keyframes()` declares a shareable @keyframes animation. The animation name
 * is the processor class name — deterministic per file + call index, exactly
 * like `css()` classes — and does not depend on the frame values, so the call
 * is replaced in both the eval and runtime phases with the bare name string
 * (the `createVar` pattern). Dependent modules embed it as a plain value
 * (`animation: \`${spin} 1s\``); only this processor emits the top-level
 * `@keyframes` rule, resolved from the frames at build time.
 */
export default class KeyframesProcessor extends BaseProcessor {
  private readonly expressions: readonly ExpressionValue[];

  constructor(
    params: ConstructorParameters<typeof BaseProcessor>[0],
    ...args: TailProcessorParams
  ) {
    super([params[0]], ...args);
    this.expressions = getCallExpressions(params);
    if (this.expressions.length !== 1) {
      throw new Error("dx-styles keyframes() takes exactly one keyframes object.");
    }

    collectDependencies(this, this.expressions);
  }

  get asSelector(): string {
    return this.className;
  }

  get value(): ReturnType<BaseProcessor["astService"]["stringLiteral"]> {
    return this.astService.stringLiteral(this.className);
  }

  build(values: ValueCache): void {
    assertDxStylesOptions(this.options, this.context);
    const frames = expectKeyframesConfig(resolveExpressionValue(this.expressions[0], values));

    // Outside layers: @keyframes take no part in the cascade of element
    // styles, and a layer would only rank @keyframes of the same name. With
    // `cascade` the artifact also carries the verbatim order statement.
    this.artifacts.push(
      createCssArtifact(
        this.options,
        this.context,
        ruleForKeyframes(this.className, this.displayName, toCSS(frames), this.location),
        "none",
      ),
    );
    this.artifacts.push(
      createExplainArtifact([
        {
          className: this.className,
          composeRefs: [],
          frames: Object.keys(frames).sort((left, right) => left.localeCompare(right)),
          kind: "keyframes",
          node: "keyframes",
          preevalClassName: createRuntimeClassName("dxk", frames),
        },
      ]),
    );
  }

  doEvaltimeReplacement(): void {
    this.replacer(this.astService.stringLiteral(this.className), false);
  }

  doRuntimeReplacement(): void {
    this.replacer(this.astService.stringLiteral(this.className), false);
  }
}
