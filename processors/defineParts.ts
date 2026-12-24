import type { TailProcessorParams, ValueCache } from "@wyw-in-js/processor-utils";
import type { ExpressionValue } from "@wyw-in-js/shared";

import { type BlockData, buildParts } from "../src/parts-core.js";
import { createValueNode } from "./serialization.js";
import {
  assertDxStylesOptions,
  BaseProcessor,
  collectDependencies,
  createImportedPreevalCallNode,
  createManifestArtifact,
  createPreevalCallNode,
  getCallExpressions,
  resolveExpressionValue,
  writesMetadata,
} from "./shared.js";

/**
 * `defineParts()` names the parts of a component and their states. As with
 * `createTokenContract()`, the call is replaced with its value, a plain object
 * literal, so that an application reads the parts of a published library without
 * running the package. The call emits no CSS of its own.
 */
export default class DefinePartsProcessor extends BaseProcessor {
  protected readonly buildValue: typeof buildParts = buildParts;

  /** The function that WyW evaluates in place of the call. */
  protected readonly preevalName: string = "preevalDefineParts";

  private readonly expressions: readonly ExpressionValue[];

  private block: BlockData | null;

  constructor(
    params: ConstructorParameters<typeof BaseProcessor>[0],
    ...args: TailProcessorParams
  ) {
    super([params[0]], ...args);
    this.expressions = getCallExpressions(params);
    collectDependencies(this, this.expressions);
    this.block = null;
  }

  get asSelector(): string {
    return `.${this.className}`;
  }

  get value(): ReturnType<BaseProcessor["astService"]["callExpression"]> {
    return createPreevalCallNode(
      this.astService,
      this.astService.identifier(this.preevalName),
      this.expressions,
    );
  }

  build(values: ValueCache): void {
    assertDxStylesOptions(this.options, this.context);
    const [first, parts, options] = this.expressions.map((expression) =>
      resolveExpressionValue(expression, values),
    );

    this.block = this.buildValue(first, parts, options);

    if (writesMetadata(this.options)) {
      const { $block: base } = Object(first) as { readonly $block?: BlockData };
      this.artifacts.push(createManifestArtifact({ base, kind: "parts", value: this.block }));
    }
  }

  doEvaltimeReplacement(): void {
    this.replacer(
      () => createImportedPreevalCallNode(this.astService, this.preevalName, this.expressions),
      false,
    );
  }

  doRuntimeReplacement(): void {
    const { block } = this;

    if (block === null) {
      throw new Error("dx-styles defineParts() block is not available.");
    }

    this.replacer(() => createValueNode(this.astService, block), false);
  }
}
