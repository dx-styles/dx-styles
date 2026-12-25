import { compareCodePoints, isPlainObject } from "./contract-core.js";
import {
  canOverlap,
  type ManifestArtifact,
  type ManifestDeclaration,
  readsAttribute,
  readState,
  type State,
  toLowerAscii,
} from "./parts-core.js";
import type { ThemeDeclarations } from "./theme-core.js";

/**
 * `dx-styles/manifest`: makes one file of what a library declares, from the metadata of its build.
 *
 * Other packages read the file. Its format is experimental: a minor release may change it, and `version`
 * then goes up. Within one version it gains fields, and none changes its meaning or goes away. What the
 * file cannot state truly is an error, since a reader would not notice it.
 */

/**
 * What a library lets others style. The format is experimental: a minor release may change it, and
 * `version` then goes up. Within one version it gains fields: ignore those that you do not know.
 */
export interface StylingManifest {
  readonly version: 1;
  /** The components, by name. */
  readonly blocks: readonly {
    readonly name: string;
    /** Another library declares the block, and this one adds to it. */
    readonly extension?: true;
    readonly parts: readonly {
      readonly key: string;
      readonly className: string;
      /** The other library declares the part, and only the states are new. */
      readonly extension?: true;
      readonly states: readonly {
        readonly name: string;
        /** Follows the class of the part. In a state with `values` it matches any of them. */
        readonly selector: string;
        readonly values?: readonly { readonly value: string; readonly selector: string }[];
        /** Not there in a state on a selector. */
        readonly attribute?: string;
        /** The one value of the attribute. Without `value` and `values`, its presence is the state. */
        readonly value?: string;
      }[];
    }[];
  }[];
  /** The custom properties of the contracts, but for those of internal ones. */
  readonly variables: readonly {
    readonly name: string;
    /** The prefix of the contract. */
    readonly contract: string;
    readonly default?: string;
    readonly description?: string;
    readonly category?: string;
    /** Not there in a stable property. */
    readonly stability?: string;
    readonly deprecated?: string | true;
    /** Where the library's own styles may set it: `"themes"`, or the element of a part. */
    readonly declaredOn?: readonly (string | { readonly block: string; readonly part: string })[];
  }[];
  /** The custom properties that each theme sets on its target. The entries of one target add up. */
  readonly themes: readonly {
    /** The target: a class, or any other selector. */
    readonly className?: string;
    readonly selector?: string;
    /** The sublayer of a build with `cascade`. A later one wins. */
    readonly sublayer?: string;
    /** The at-rules around the declarations, the outermost first. */
    readonly condition?: readonly string[];
    readonly variables: Readonly<Record<string, string>>;
  }[];
  /** The variants of the recipes over parts, by component. The block may be another library's. */
  readonly recipes: readonly {
    readonly block: string;
    readonly parts: readonly {
      readonly key: string;
      readonly className: string;
      /** The part carries an attribute for each axis, and the selectors of the values match it. */
      readonly variantAttributes?: true;
    }[];
    readonly variants: readonly {
      readonly axis: string;
      /** The value of a component that chooses none, if it is one of `values`. */
      readonly default?: string;
      readonly values: readonly {
        readonly value: string;
        /**
         * Follows the class of a part with `variantAttributes`. Not there if no part has it, or for
         * `false` in an axis without a default, where no attribute tells it apart from no choice.
         */
        readonly selector?: string;
      }[];
    }[];
  }[];
}

const CALL = "dx-styles collectStylingManifest()";
const IMPORTANT = /!\s*important\s*$/iu;
const ONE_CLASS = /^\.[-\w\u{80}-\u{10ffff}]+$/u;

/** A declaration, and the module that holds it. */
interface Declared<TKind extends ManifestDeclaration["kind"]> {
  readonly data: Extract<ManifestDeclaration, { readonly kind: TKind }>;
  readonly source: string;
}

interface PartSpec {
  readonly localStates?: Readonly<Record<string, unknown>>;
  readonly states?: readonly string[];
}

/** What a block and an extension both publish. */
interface Declaration {
  readonly parts: Readonly<Record<string, PartSpec>>;
  readonly states: Readonly<Record<string, unknown>>;
}

/** The value of `defineParts()` or `extendParts()`. */
interface PublishedParts {
  readonly $block?: Declaration & { readonly name: string };
  readonly $extension?: Declaration & {
    readonly block: string;
    readonly blockParts: Declaration["parts"];
  };
}

interface PartHandle {
  readonly className: string;
  readonly is: Readonly<Record<string, string | Readonly<Record<string, string>>>>;
}

/** What a name stands for, and the module that says so. */
type Meaning = readonly [meaning: string, source: string];

/** The names of a library, and a line about each that stands for two things. */
class Names {
  readonly problems: string[] = [];
  private readonly known = new Map<string, Meaning>();

  /** Whether the name is new. A second declaration is a problem `always`, or when it `differs`. */
  add(name: string, problem: "always" | "differs", ...meaning: Meaning): boolean {
    const known = this.known.get(name);

    if (known === undefined) {
      this.known.set(name, meaning);
      return true;
    }

    if (problem === "always" || known[0] !== meaning[0]) {
      this.report(name, known, meaning);
    }

    return false;
  }

  /** The module that has declared a name. */
  find(name: string): string {
    return this.known.get(name)?.[1] ?? "";
  }

  report(name: string, [one, source]: Meaning, [other, otherSource]: Meaning): void {
    const second = one === other ? `in ${otherSource}` : `${other} in ${otherSource}`;
    this.problems.push(`- ${name}: ${one} in ${source} and ${second}`);
  }
}

const quote = (name: string) => JSON.stringify(name);

function isMetadata(file: unknown): file is {
  readonly processors: readonly { readonly artifacts: readonly (readonly [string, unknown])[] }[];
  readonly source: string;
} {
  return isPlainObject(file) && typeof file.source === "string" && Array.isArray(file.processors);
}

/** Reads the declarations, in the order of their texts, so that the name of no file decides it. */
function readDeclarations(metadata: unknown) {
  const files = Array.isArray(metadata) && metadata.every(isMetadata) ? metadata : [];
  const sources = files.map(({ source }) => source);
  const repeated = sources.find((source, index) => sources.indexOf(source) !== index);

  if (repeated !== undefined) {
    throw new Error(`${CALL} got two files for ${repeated}. Pass the metadata of one build.`);
  }

  const declared = files
    .flatMap(({ processors, source }) =>
      processors
        .flatMap(({ artifacts }) => artifacts)
        .filter(([name]) => name === "dx-styles:manifest")
        .map(([, data]) => ({
          data: data as ManifestArtifact[1],
          source,
          text: JSON.stringify(data),
        })),
    )
    .sort(
      (left, right) =>
        compareCodePoints(left.text, right.text) || compareCodePoints(left.source, right.source),
    );

  if (declared.length === 0 || declared.some(({ data }) => data.version !== 1)) {
    throw new Error(
      `${CALL} found no declaration of dx-styles. Build with outputMetadata: true, and pass the parsed .wyw-in-js.json files.`,
    );
  }

  return <TKind extends ManifestDeclaration["kind"]>(kind: TKind) =>
    declared.filter(({ data }) => data.kind === kind) as unknown as Declared<TKind>[];
}

/** The states of a part by name: those that it lists, then its local ones. */
function listStates(
  { localStates = {}, states = [] }: PartSpec,
  vocabulary: Declaration["states"],
): readonly (readonly [name: string, entry: unknown])[] {
  return [
    ...states.map((name) => [name, vocabulary[name]] as const),
    ...Object.entries(localStates),
  ];
}

function describeState(name: string, { attribute, isChoice, values }: State, is: PartHandle["is"]) {
  const selectors = is[name];
  // Each one starts with the "&" of a style object.
  const readSelector = (key: string) =>
    (typeof selectors === "string" ? selectors : selectors[key]).slice(1);

  return {
    name,
    selector: readSelector("any"),
    values: isChoice
      ? values?.map((value) => ({ value, selector: readSelector(value) }))
      : undefined,
    attribute,
    value: isChoice ? undefined : values?.[0],
  };
}

function collectBlocks(
  declared: readonly Declared<"parts">[],
  names: Names,
): StylingManifest["blocks"] {
  const blocks = new Map<
    string,
    {
      readonly name: string;
      readonly extension?: true;
      readonly parts: {
        readonly key: string;
        readonly className: string;
        readonly extension?: true;
        readonly states: {
          readonly entry: ReturnType<typeof describeState>;
          readonly source: string;
          readonly state: State;
        }[];
      }[];
    }
  >();
  const isExtension = ({ data }: Declared<"parts">) => data.base !== undefined;

  // The blocks first: one that this build declares is no extension.
  for (const { data, source } of [
    ...declared.filter((call) => !isExtension(call)),
    ...declared.filter(isExtension),
  ]) {
    const { $block, $extension, ...handles } = data.value as unknown as PublishedParts &
      Readonly<Record<string, PartHandle>>;
    const base = data.base as unknown as Declaration | undefined;
    const name = $block?.name ?? $extension?.block ?? "";
    const specs = { ...$block?.parts, ...$extension?.blockParts, ...$extension?.parts };
    const vocabulary = { ...base?.states, ...$block?.states, ...$extension?.states };

    if ($block && !names.add(`the block ${quote(name)}`, "always", "defineParts()", source)) {
      continue;
    }

    const block = blocks.get(name) ?? { name, extension: $block ? undefined : true, parts: [] };
    blocks.set(name, block);

    for (const [key, { className, is }] of Object.entries(handles)) {
      const owner = `the part ${quote(key)} of ${quote(name)}`;
      const basePart = base && Object.hasOwn(base.parts, key) ? base.parts[key] : undefined;
      names.add(owner, "differs", `the class ${className}`, source);
      names.add(
        `the class ${toLowerAscii(className)} of ${quote(name)}`,
        "differs",
        `the part ${quote(key)}`,
        source,
      );
      let part = block.parts.find((other) => other.key === key);

      if (part === undefined) {
        // The block of this build has all of its parts, so this one is another library's.
        part = { key, className, extension: basePart ? true : undefined, states: [] };
        block.parts.push(part);
      }

      const oldStates = listStates(basePart ?? {}, {}).map(([state]) => state);

      for (const [state, published] of listStates(specs[key], vocabulary)) {
        if (oldStates.includes(state)) {
          continue;
        }

        const read = readState(CALL, state, published, true);
        const entry = describeState(state, read, is);
        const meaning = `the ${read.isChoice ? "values" : "selector"} ${entry.selector}`;

        if (!names.add(`the state ${quote(state)} on ${owner}`, "differs", meaning, source)) {
          continue;
        }

        for (const other of part.states.filter((placed) => canOverlap(read, placed.state))) {
          names.report(
            `the attribute ${read.attribute} on ${owner}`,
            [`the state ${quote(other.entry.name)}`, other.source],
            [`the state ${quote(state)}`, source],
          );
        }

        part.states.push({ entry, source, state: read });
      }
    }
  }

  return Array.from(blocks.values(), ({ parts, ...block }) => ({
    ...block,
    parts: parts.map(({ states, ...part }) => ({
      ...part,
      states: states.map(({ entry }) => entry),
    })),
  })).sort((left, right) => compareCodePoints(left.name, right.name));
}

function collectVariables(
  declared: readonly Declared<"contract">[],
  names: Names,
): StylingManifest["variables"] {
  const readFirstName = ({ data }: Declared<"contract">) => data.leaves[0]?.name ?? "";

  return [...declared]
    .sort(
      (left, right) =>
        compareCodePoints(left.data.contract, right.data.contract) ||
        compareCodePoints(readFirstName(left), readFirstName(right)),
    )
    .flatMap(({ data: { contract, internal, leaves }, source }) =>
      leaves
        .map((leaf) => ({
          name: leaf.name,
          contract,
          default: leaf.default,
          description: leaf.description,
          category: leaf.category,
          stability: leaf.stability === "stable" ? undefined : leaf.stability,
          deprecated: leaf.deprecated,
          declaredOn: leaf.declaredOn,
        }))
        .filter((variable) => {
          const meaning = `${JSON.stringify(variable)}${internal ? " of an internal contract" : ""}`;
          return (
            names.add(`the property ${variable.name}`, "differs", meaning, source) && !internal
          );
        }),
    );
}

interface ThemeRule {
  readonly condition: readonly string[];
  readonly variables: readonly (readonly [name: string, value: string])[];
}

/** The custom properties of a rule, and of each at-rule block in it that sets one. */
function listRules(
  declarations: ThemeDeclarations,
  condition: readonly string[] = [],
): readonly ThemeRule[] {
  const blocks: ThemeRule[] = [];
  const variables: [string, string][] = [];

  for (const [key, value] of Object.entries(declarations)) {
    if (typeof value === "object") {
      blocks.push(...listRules(value, [...condition, key]));
    } else if (key.startsWith("--") && value !== "") {
      variables.push([key, String(value)]);
    }
  }

  return [
    ...(condition.length === 0 || variables.length > 0 ? [{ condition, variables }] : []),
    ...blocks,
  ];
}

function collectThemes(
  declared: readonly Declared<"theme">[],
  names: Names,
): StylingManifest["themes"] {
  const themes = new Map<
    string,
    StylingManifest["themes"][number] & { readonly variables: Record<string, string> }
  >();
  const readTarget = ({ data }: Declared<"theme">) =>
    (data.selector ?? `.${data.className}`).trim();

  for (const theme of [...declared].sort(
    (left, right) =>
      (left.data.place ?? 0) - (right.data.place ?? 0) ||
      compareCodePoints(readTarget(left), readTarget(right)),
  )) {
    const { assignments, className, extra, sublayer } = theme.data;
    const call = className === undefined ? "createGlobalTheme()" : "createTheme()";
    const target = readTarget(theme);
    const place = sublayer === undefined ? target : `${target} in the sublayer ${quote(sublayer)}`;
    const rules = [...listRules(assignments), ...listRules(extra)];

    if (
      className !== undefined &&
      !names.add(`the theme ${quote(className)}`, "always", call, theme.source)
    ) {
      continue;
    }

    for (const name of new Set(rules.flatMap(({ variables }) => variables.map(([key]) => key)))) {
      names.add(`the property ${name} on ${place}`, "always", call, theme.source);
    }

    for (const { condition, variables } of rules) {
      const id = JSON.stringify([place, condition]);
      const entry = themes.get(id) ?? {
        // One target has one spelling, in the files of all libraries.
        ...(ONE_CLASS.test(target) ? { className: target.slice(1) } : { selector: target }),
        sublayer,
        condition: condition.length === 0 ? undefined : condition,
        variables: {},
      };
      themes.set(id, entry);

      for (const [name, value] of variables) {
        // `extra` comes after the values, and does not win over one with `!important`.
        if (IMPORTANT.test(value) || !IMPORTANT.test(entry.variables[name] ?? "")) {
          entry.variables[name] = value;
        }
      }
    }
  }

  return [...themes.values()];
}

function collectRecipes(
  declared: readonly Declared<"recipe">[],
  blocks: StylingManifest["blocks"],
  names: Names,
): StylingManifest["recipes"] {
  // They come in the order of their texts, which start with the name of the block.
  return declared.map(({ data: { attributes, block, parts, variants }, source }) => {
    const blockParts = blocks.find(({ name }) => name === block)?.parts ?? [];

    // A state that the block has itself stops the build of the recipe, and one of an extension,
    // which the recipe does not know, is found here.
    for (const { key } of parts.filter(({ variantAttributes }) => variantAttributes)) {
      const owner = `the part ${quote(key)} of ${quote(block)}`;
      const states = blockParts.find((part) => part.key === key)?.states ?? [];

      for (const [axis, attribute] of Object.entries(attributes)) {
        for (const state of states.filter((entry) => readsAttribute(entry, attribute))) {
          const name = `the state ${quote(state.name)}`;
          names.report(
            `the attribute ${attribute} on ${owner}`,
            [name, names.find(`${name} on ${owner}`)],
            [`the axis ${quote(axis)}`, source],
          );
        }
      }
    }

    return { block, parts, variants };
  });
}

/**
 * Makes the styling manifest of a library from the `.wyw-in-js.json` files of one build, parsed, in
 * any order. Throws one error that lists the names that are declared twice.
 */
export function collectStylingManifest(metadata: readonly unknown[]): StylingManifest {
  const read = readDeclarations(metadata);
  const names = new Names();
  const blocks = collectBlocks(read("parts"), names);
  const manifest: StylingManifest = {
    version: 1,
    blocks,
    variables: collectVariables(read("contract"), names),
    themes: collectThemes(read("theme"), names),
    recipes: collectRecipes(read("recipe"), blocks, names),
  };

  if (names.problems.length > 0) {
    throw new Error(`${CALL} found names that are declared twice:\n${names.problems.join("\n")}`);
  }

  // Without the fields that are undefined, as a reader of the file gets it.
  return JSON.parse(JSON.stringify(manifest)) as StylingManifest;
}
