import type { TailProcessorParams, ValueCache } from "@wyw-in-js/processor-utils";
import type { ExpressionValue } from "@wyw-in-js/shared";

import { createValueNode } from "./serialization.js";
import {
  assertDxStylesOptions,
  BaseProcessor,
  buildContract,
  collectDependencies,
  type ContractDefinition,
  createImportedPreevalCallNode,
  createManifestArtifact,
  createPreevalCallNode,
  getCallExpressions,
  resolveExpressionValue,
  writesMetadata,
} from "./shared.js";

interface FileContract {
  readonly bindingName: string;
  readonly definition: ContractDefinition;
}

// The contracts of each file by the index of their calls. WyW gives every
// processor of one transform of a file the same context object.
const contractsByFile = new WeakMap<object, Map<number, FileContract>>();

/**
 * Two contracts of a file may share a readable name, as in 1.x. A hashed name
 * that another contract of the file also has is an error: both would write one
 * custom property, and nothing in the source shows it.
 */
function assertOwnNames(context: object, index: number, contract: FileContract): void {
  const contracts = contractsByFile.get(context) ?? new Map<number, FileContract>();
  contractsByFile.set(context, contracts);

  for (const [otherIndex, other] of contracts) {
    if (
      otherIndex === index ||
      (other.definition.naming !== "hash" && contract.definition.naming !== "hash")
    ) {
      continue;
    }

    const names = new Set(other.definition.leaves.map((leaf) => leaf.name));
    const shared = contract.definition.leaves.find((leaf) => names.has(leaf.name));

    if (shared !== undefined) {
      throw new Error(
        `dx-styles createTokenContract() contracts "${other.bindingName}" and "${contract.bindingName}" of one file both have the name ${shared.name}. Give one of them another prefix, or give the leaf a $name.`,
      );
    }
  }

  contracts.set(index, contract);
}

/**
 * `createTokenContract()` declares a public token contract: a (possibly nested)
 * object whose leaves are `var(--<prefix>-<path>)` strings with stable, readable
 * names that consumers depend on, or stable hashed ones with `naming: "hash"`. It
 * is the "public" counterpart to `createVar`, whose names are private.
 *
 * As a processor the call is replaced with the resolved contract itself — a plain
 * object literal at runtime, a `preevalCreateTokenContract()` shim at eval time —
 * instead of being left as a live `createTokenContract()` call. That keeps the
 * contract's construction out of the eval graph of every style file that reads it
 * (the call is no longer re-executed per consumer; downstream sees a literal).
 *
 * The names are a pure function of the `(shape, options)` arguments, so this
 * build-time output is byte-identical to the runtime fallback in `internal.ts`;
 * both name leaves with `buildContract` of `src/contract-core.ts`, which WyW's
 * static resolution also runs through `preevalCreateTokenContract` (the
 * manifest's `preeval-call`). The call emits no CSS of its own —
 * `createTheme()`/`assignVars()` consume the contract and emit the rules.
 */
export default class CreateTokenContractProcessor extends BaseProcessor {
  private readonly expressions: readonly ExpressionValue[];

  private definition: ContractDefinition | null;

  constructor(
    params: ConstructorParameters<typeof BaseProcessor>[0],
    ...args: TailProcessorParams
  ) {
    super([params[0]], ...args);
    this.expressions = getCallExpressions(params);
    collectDependencies(this, this.expressions);
    this.definition = null;
  }

  get asSelector(): string {
    return `.${this.className}`;
  }

  get value(): ReturnType<BaseProcessor["astService"]["callExpression"]> {
    return createPreevalCallNode(
      this.astService,
      this.astService.identifier("preevalCreateTokenContract"),
      this.expressions,
    );
  }

  build(values: ValueCache): void {
    assertDxStylesOptions(this.options, this.context);
    const shape = resolveExpressionValue(this.expressions[0], values);
    const options = resolveExpressionValue(this.expressions[1], values);
    const definition = buildContract(shape, options);

    assertOwnNames(this.context, this.idx, { bindingName: this.displayName, definition });
    this.definition = definition;

    if (writesMetadata(this.options)) {
      const { internal, leaves } = definition;
      const contract = (options as { readonly prefix: string }).prefix.trim();
      this.artifacts.push(createManifestArtifact({ contract, internal, kind: "contract", leaves }));
    }
  }

  doEvaltimeReplacement(): void {
    this.replacer(
      () =>
        createImportedPreevalCallNode(
          this.astService,
          "preevalCreateTokenContract",
          this.expressions,
        ),
      false,
    );
  }

  doRuntimeReplacement(): void {
    if (this.definition === null) {
      throw new Error("dx-styles createTokenContract() contract is not available.");
    }
    const { contract } = this.definition;

    this.replacer(() => createValueNode(this.astService, contract), false);
  }
}
