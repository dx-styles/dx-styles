import { ROLE_SUBLAYERS } from "../src/theme-core.js";
import { isCssLayerName } from "./cascade.js";
import {
  baseLookupDir,
  describeWalkStop,
  findDependency,
  type PackageJson,
  type PackageRecord,
  walkFromFile,
  type WalkStop,
} from "./package-walk.js";

/**
 * `cascade.after`: the published `"dx-styles": { "layers": [...] }` field of
 * each kit a build is built on, its reading rule, the merge rule with its
 * transitive read, and the check of the package's own field. The resolution
 * runs once per package and is cached for the build process.
 */

function isJsonObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * The layers a package publishes, by the field's reading rule: null when it
 * publishes none (`"dx-styles"` absent, or an object without `layers`). A key
 * the reader does not know is ignored; a malformed field is a build error.
 */
export function readPublishedLayers(json: PackageJson, name: string): string[] | null {
  const field = json["dx-styles"];

  if (field === undefined) {
    return null;
  }

  if (!isJsonObject(field)) {
    throw new Error(`dx-styles: package.json "dx-styles" of ${name} is not an object.`);
  }

  const { layers } = field;

  if (layers === undefined) {
    return null;
  }

  if (!Array.isArray(layers) || layers.length === 0 || !layers.every(isCssLayerName)) {
    throw new Error(
      `dx-styles: package.json "dx-styles".layers of ${name} is not a non-empty list of CSS layer names.`,
    );
  }

  const seen = new Set<string>();
  for (const layer of layers as readonly string[]) {
    if (seen.has(layer)) {
      throw new Error(`dx-styles: package.json "dx-styles".layers of ${name} lists "${layer}" twice.`);
    }

    seen.add(layer);
  }

  return [...(layers as readonly string[])];
}

export interface CascadeAfterRequest {
  readonly after?: readonly string[];
  /** The file name that WyW gives the processor. */
  readonly filename: unknown;
  readonly layer: string;
  readonly sublayers?: readonly string[];
  /**
   * Where a base's own bases are looked up for the transitive read: `"base"`
   * (the default), from the base's own folder, as Node resolves the base's own
   * imports; `"package"`, from this package's folder; `"none"` turns the
   * transitive read off. The processors always pass the default.
   */
  readonly transitiveFrom?: "base" | "none" | "package";
}

export interface CascadeAfterResult {
  /** Every library layer below this build, base first. */
  readonly chain: readonly string[];
  /** The layers this build declares: its chain, then its own layer. */
  readonly declared: readonly string[];
  readonly packageName: null | string;
}

interface Publisher {
  readonly dir: string;
  readonly json: PackageJson;
  readonly layers: readonly string[];
  readonly name: string;
  readonly via: "node_modules" | "pnp";
}

type TransitiveFrom = NonNullable<CascadeAfterRequest["transitiveFrom"]>;

const resultOf = new Map<string, CascadeAfterResult | Error>();

function dependencyNames(json: PackageJson): string[] {
  const names: string[] = [];

  for (const key of ["dependencies", "peerDependencies"]) {
    const value = json[key];

    if (isJsonObject(value)) {
      for (const name of Object.keys(value)) {
        if (!names.includes(name)) {
          names.push(name);
        }
      }
    }
  }

  return names;
}

function sameList(left: readonly string[], right: readonly string[]): boolean {
  return left.length === right.length && left.every((entry, index) => entry === right[index]);
}

/**
 * Resolves `cascade.after` of a build to its chain: every library layer below
 * this build, base first. Throws the build errors of `cascade.after` and of the
 * published field. Cached per package folder, layer, `after`, sublayer list
 * and `transitiveFrom`; a module that belongs to no package is resolved anew.
 */
export function resolveCascadeAfter(request: CascadeAfterRequest): CascadeAfterResult {
  const sublayers = request.sublayers ?? ROLE_SUBLAYERS;
  const after = request.after ?? [];
  const transitiveFrom = request.transitiveFrom ?? "base";
  const stop = walkFromFile(request.filename);
  const pkg = stop.kind === "package" ? stop.pkg : null;

  if (pkg === null) {
    return resolveUncached(request.layer, after, transitiveFrom, null, stop, request.filename);
  }

  const key = JSON.stringify([pkg.dir, request.layer, after, sublayers, transitiveFrom]);
  const cached = resultOf.get(key);

  if (cached instanceof Error) {
    throw cached;
  }

  if (cached !== undefined) {
    return cached;
  }

  try {
    const result = resolveUncached(request.layer, after, transitiveFrom, pkg, stop, request.filename);
    resultOf.set(key, result);
    return result;
  } catch (error) {
    if (error instanceof Error) {
      resultOf.set(key, error);
    }

    throw error;
  }
}

function checkEntries(who: string, layer: string, after: readonly string[]): void {
  const seen = new Set<string>();

  for (const entry of after) {
    if (!isCssLayerName(entry)) {
      throw new Error(
        `dx-styles: cascade.after of ${who} names ${JSON.stringify(entry)}, which is not a CSS layer name.`,
      );
    }

    if (seen.has(entry)) {
      throw new Error(`dx-styles: cascade.after of ${who} names "${entry}" twice.`);
    }

    seen.add(entry);

    if (entry === layer) {
      throw new Error(
        `dx-styles: cascade.after of ${who} names "${entry}", this build's own layer. List only the layers of kits this one is built on.`,
      );
    }

    if (layer.startsWith(`${entry}.`)) {
      throw new Error(
        `dx-styles: cascade.after of ${who} names "${entry}", which holds this build's own layer "${layer}". List only the layers of kits this one is built on.`,
      );
    }

    if (entry.startsWith(`${layer}.`)) {
      throw new Error(
        `dx-styles: cascade.after of ${who} names "${entry}", which is inside this build's own layer "${layer}". List only the layers of kits this one is built on.`,
      );
    }
  }
}

function describeFilename(filename: unknown, stop: WalkStop): string {
  return stop.kind === "not-a-path" ? JSON.stringify(String(filename)) : String(filename);
}

/** The relations of the published lists: lower < higher, with the list that gives each. */
class Relations {
  readonly edges = new Map<string, Set<string>>();

  readonly order: string[] = [];

  readonly why = new Map<string, string>();

  touch(name: string): void {
    if (!this.edges.has(name)) {
      this.edges.set(name, new Set());
      this.order.push(name);
    }
  }

  add(publisher: Publisher): void {
    const { layers } = publisher;
    const own = layers[layers.length - 1];
    this.touch(own);

    for (const lower of layers.slice(0, -1)) {
      this.touch(lower);
      this.edges.get(lower)?.add(own);
      this.why.set(`${lower}\0${own}`, `${publisher.name} publishes ${layers.join(", ")}`);
    }
  }

  /** A topological order; names that do not build on each other keep the order of first appearance. */
  merge(who: string): string[] {
    const indegree = new Map(this.order.map((name) => [name, 0]));
    for (const higher of this.edges.values()) {
      for (const name of higher) {
        indegree.set(name, (indegree.get(name) ?? 0) + 1);
      }
    }

    const chain: string[] = [];
    const ready = this.order.filter((name) => indegree.get(name) === 0);

    while (ready.length > 0) {
      ready.sort((left, right) => this.order.indexOf(left) - this.order.indexOf(right));
      const name = ready.shift() as string;
      chain.push(name);

      for (const higher of this.edges.get(name) ?? []) {
        indegree.set(higher, (indegree.get(higher) ?? 0) - 1);
        if (indegree.get(higher) === 0) {
          ready.push(higher);
        }
      }
    }

    if (chain.length !== this.order.length) {
      const cycle = this.findCycle(this.order.filter((name) => !chain.includes(name)));
      const sources = [
        ...new Set(
          cycle.map((name, index) => this.why.get(`${name}\0${cycle[(index + 1) % cycle.length]}`)),
        ),
      ];
      throw new Error(
        `dx-styles: the published layers that cascade.after of ${who} reads form a cycle: ${[...cycle, cycle[0]].join(" < ")} (${sources.join("; ")}). Each list gives only that the names before the publishing kit's own layer rank below it, and these lists cannot all hold.`,
      );
    }

    return chain;
  }

  private findCycle(nodes: readonly string[]): string[] {
    const inSet = new Set(nodes);
    const state = new Map<string, number>();
    const stack: string[] = [];
    let found: string[] = [];

    const visit = (name: string): boolean => {
      state.set(name, 1);
      stack.push(name);

      for (const next of this.edges.get(name) ?? []) {
        if (!inSet.has(next)) {
          continue;
        }

        if (state.get(next) === 1) {
          found = stack.slice(stack.indexOf(next));
          return true;
        }

        if (!state.has(next) && visit(next)) {
          return true;
        }
      }

      stack.pop();
      state.set(name, 2);
      return false;
    };

    for (const name of nodes) {
      if (!state.has(name) && visit(name)) {
        break;
      }
    }

    return found.length > 0 ? found : [...nodes];
  }
}

interface Publishers {
  /** The listed dependencies whose package.json was not found. */
  readonly missing: string[];
  readonly publishers: Publisher[];
  readonly withoutField: string[];
}

function readPublishers(pkg: PackageRecord): Publishers {
  const missing: string[] = [];
  const publishers: Publisher[] = [];
  const withoutField: string[] = [];

  for (const name of dependencyNames(pkg.json)) {
    const found = findDependency(pkg.dir, name);

    if (found === null) {
      missing.push(name);
      continue;
    }

    const layers = readPublishedLayers(found.json, name);
    if (layers === null) {
      withoutField.push(name);
    } else {
      publishers.push({ dir: found.dir, json: found.json, layers, name, via: found.via });
    }
  }

  return { missing, publishers, withoutField };
}

function unpublishedNameMessage(
  who: string,
  entry: string,
  pkg: PackageRecord,
  { missing, publishers, withoutField }: Publishers,
): string {
  const here =
    publishers.length > 0
      ? ` (${publishers.map((publisher) => `${publisher.name} publishes ${publisher.layers.join(", ")}`).join("; ")})`
      : "";
  const hints: string[] = [];
  const unscoped = (name: string) => name.replace(/^@[^/]+\//u, "");
  // A dependency with no field that depends on dx-styles itself (a kit built
  // with 1.x), or whose name without its scope is the entry.
  const legacy = withoutField.filter((name) => {
    if (name === "dx-styles") {
      return false;
    }

    if (unscoped(name) === entry) {
      return true;
    }

    const found = findDependency(pkg.dir, name);
    return found !== null && dependencyNames(found.json).includes("dx-styles");
  });

  if (legacy.length > 0) {
    hints.push(
      `If ${legacy.length === 1 ? "" : "one of "}${legacy.join(", ")} is built with cascade, its package.json needs "dx-styles": { "layers": ["${entry}"] }, with the layers of its own bases before "${entry}". If it is built with dx-styles 1.x or another tool, leave "${entry}" out of cascade.after: the application's statement orders its layer, and CSS without a layer wins over this build.`,
    );
  }

  const devDependencies = pkg.json.devDependencies;
  if (isJsonObject(devDependencies)) {
    // The devDependency whose own layer is the entry; else each whose list holds it.
    const lists: (readonly [string, readonly string[]])[] = [];

    for (const name of Object.keys(devDependencies)) {
      if (dependencyNames(pkg.json).includes(name)) {
        continue;
      }

      const found = findDependency(pkg.dir, name);
      let layers: null | string[];

      try {
        layers = found === null ? null : readPublishedLayers(found.json, name);
      } catch {
        layers = null;
      }

      if (layers?.includes(entry)) {
        lists.push([name, layers]);
      }
    }

    const owners = lists.filter(([, layers]) => layers[layers.length - 1] === entry);
    for (const [name] of owners.length > 0 ? owners : lists) {
      hints.push(
        `${name} publishes "${entry}" but is only a devDependency of ${who}: list it in peerDependencies.`,
      );
    }
  }

  const peersMeta = pkg.json.peerDependenciesMeta;
  const isOptionalPeer = (name: string) => {
    const meta = isJsonObject(peersMeta) ? peersMeta[name] : undefined;
    return isJsonObject(meta) && meta.optional === true;
  };

  // An optional peer that is not installed is absent on purpose, unless it is the kit the entry names.
  for (const name of missing.filter((missingName) => unscoped(missingName) === entry || !isOptionalPeer(missingName))) {
    hints.push(
      `${name} is in the dependencies or peerDependencies of ${who}, but its package.json was not found in node_modules: install it.`,
    );
  }

  return `dx-styles: cascade.after of ${who} names "${entry}", which no dependency publishes${here}.${hints.map((hint) => ` ${hint}`).join("")} cascade.after lists the layers of the dx-styles kits that ${who} is built on, as the "dx-styles".layers field in the package.json of each kit in its dependencies or peerDependencies gives them. The application orders its own layers in its statement, and checkCascade() reports a wrong order.`;
}

function resolveUncached(
  layer: string,
  after: readonly string[],
  transitiveFrom: TransitiveFrom,
  pkg: null | PackageRecord,
  stop: WalkStop,
  filename: unknown,
): CascadeAfterResult {
  const who = pkg?.name ?? "this build";
  checkEntries(who, layer, after);

  if (after.length > 0 && pkg === null) {
    throw new Error(
      `dx-styles: cascade.after needs the package that ${describeFilename(filename, stop)} belongs to, but ${describeWalkStop(stop)}. cascade.after is resolved from the "dependencies" and "peerDependencies" of the nearest package.json with a "name" above the compiled file.`,
    );
  }

  const relations = new Relations();

  if (pkg !== null && after.length > 0) {
    addAfterEntries(who, pkg, after, transitiveFrom, relations);
  }

  // A published chain that holds this build's own layer.
  for (const name of relations.order) {
    if (name === layer || layer.startsWith(`${name}.`) || name.startsWith(`${layer}.`)) {
      const source = [...relations.why.entries()].find(([pair]) => pair.split("\0").includes(name))?.[1];
      throw new Error(
        `dx-styles: cascade.after of ${who} reads a published chain that holds this build's own layer "${layer}"${name === layer ? "" : ` (as "${name}")`}${source === undefined ? "" : `: ${source}`}. A kit cannot be built on a kit whose chain holds its own layer; each kit of a chain has a layer of its own.`,
      );
    }
  }

  const chain = relations.merge(who);

  if (pkg !== null) {
    checkOwnField(pkg, layer, chain);
  }

  return { chain, declared: [...chain, layer], packageName: pkg?.name ?? null };
}

function addAfterEntries(
  who: string,
  pkg: PackageRecord,
  after: readonly string[],
  transitiveFrom: TransitiveFrom,
  relations: Relations,
): void {
  const found = readPublishers(pkg);
  const { publishers } = found;
  const visited = new Set<string>();

  const lookupFrom = (publisher: Publisher): string =>
    transitiveFrom === "package" ? pkg.dir : baseLookupDir(publisher);

  // The package among the publisher's dependencies that publishes `name` as its own layer.
  const findOwner = (publisher: Publisher, name: string): Publisher | null => {
    const from = lookupFrom(publisher);

    for (const dependency of dependencyNames(publisher.json)) {
      const found = findDependency(from, dependency);

      if (found === null) {
        continue;
      }

      const layers = readPublishedLayers(found.json, dependency);
      if (layers?.[layers.length - 1] === name) {
        return { dir: found.dir, json: found.json, layers, name: dependency, via: found.via };
      }
    }

    return null;
  };

  const addList = (publisher: Publisher): void => {
    const id = `${publisher.dir}\0${publisher.name}`;

    if (visited.has(id)) {
      return;
    }

    visited.add(id);
    relations.add(publisher);

    if (transitiveFrom === "none") {
      return;
    }

    for (const lower of publisher.layers.slice(0, -1)) {
      const owner = findOwner(publisher, lower);
      if (owner !== null) {
        addList(owner);
      }
    }
  };

  for (const entry of after) {
    const owners = publishers.filter((publisher) => publisher.layers.includes(entry));

    if (owners.length === 0) {
      const parent = publishers
        .flatMap((publisher) => publisher.layers)
        .find((name) => entry.startsWith(`${name}.`));

      if (parent !== undefined) {
        throw new Error(
          `dx-styles: cascade.after of ${who} names "${entry}", a sublayer of "${parent}", which a dependency publishes. List the published layer ("${parent}"): a sublayer name declares that sublayer before the base kit's own statement does and changes the base's role order.`,
        );
      }

      throw new Error(unpublishedNameMessage(who, entry, pkg, found));
    }

    relations.touch(entry);

    for (const owner of owners) {
      if (owner.layers[owner.layers.length - 1] === entry) {
        addList(owner);
      } else if (transitiveFrom !== "none") {
        // A deeper base named directly: its own list, where its package
        // resolves among the publisher's bases.
        const own = findOwner(owner, entry);
        if (own !== null) {
          addList(own);
        }
      }
    }
  }
}

function checkOwnField(pkg: PackageRecord, layer: string, chain: readonly string[]): void {
  const mine = readPublishedLayers(pkg.json, pkg.name);

  if (mine === null) {
    return;
  }

  const last = mine[mine.length - 1];

  if (layer !== last && layer.startsWith(`${last}.`)) {
    const declares = [...chain, last];
    if (!sameList(mine, declares)) {
      throw new Error(
        `dx-styles: package.json "dx-styles".layers of ${pkg.name} is ${JSON.stringify(mine)}, but this build, whose layer "${layer}" lies inside "${last}", declares ${JSON.stringify(declares)}. List in its cascade.after the kits that the build of "${last}" lists, so that it declares ${JSON.stringify(mine)}.`,
      );
    }

    return;
  }

  const declares = [...chain, layer];
  if (!sameList(mine, declares)) {
    const declared = mine.filter((name) => declares.includes(name));
    const undeclared = mine.filter((name) => !declares.includes(name));
    const field = `"dx-styles": { "layers": ${JSON.stringify(declares)} }`;
    // A field that only adds bases to what the build declares is more likely right than wrong.
    const cure =
      layer === last && sameList(declared, declares)
        ? `Write after: ${JSON.stringify(mine.slice(0, -1))} in cascade. If ${pkg.name} is not built on ${undeclared.join(" or ")}, write ${field} instead.`
        : `Write ${field} so that kits built on ${pkg.name} read the right order.`;

    throw new Error(
      `dx-styles: package.json "dx-styles".layers of ${pkg.name} is ${JSON.stringify(mine)}, but this build declares ${JSON.stringify(declares)}. ${cure}`,
    );
  }
}
