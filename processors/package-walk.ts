import { existsSync, readFileSync, realpathSync } from "node:fs";
import { createRequire } from "node:module";
import { basename, dirname, isAbsolute, join } from "node:path";

/**
 * The one walk rule for the processors' reads of `package.json`, shared by
 * `cascade.after` and the default salt:
 *
 * 1. It starts at the file name that WyW gives the processor, without a query
 *    or a hash; a name that is not an absolute path (a framework's virtual
 *    module) belongs to no package.
 * 2. The package is the first `package.json` with a non-empty string `name`
 *    from the file's folder upward; one without a name is passed when it
 *    declares none of `dependencies`, `devDependencies`, `peerDependencies`,
 *    `optionalDependencies` and `workspaces`.
 * 3. The walk stops with no package at a `package.json` without a name that
 *    declares one of those keys, at a folder named `node_modules`, and at the
 *    file system root; it is cached per folder.
 * 4. A dependency's `package.json` is `node_modules/<name>/package.json` in
 *    the package root or the first folder above it that has one, never found
 *    through `exports`; under Yarn PnP it is the folder that PnP's record of
 *    the package's dependencies gives.
 * 5. A base's own bases are looked up the same way from the base's own folder:
 *    its real path, or under Yarn PnP the folder PnP gives it.
 *
 * The caches live as long as the build process: an edit of a `package.json`
 * reaches the build after a restart.
 */

export type PackageJson = Readonly<Record<string, unknown>>;

export interface PackageRecord {
  /** The folder of the package.json: the package root. */
  readonly dir: string;
  readonly file: string;
  readonly json: PackageJson;
  readonly name: string;
}

/** Where the walk from a compiled file stops. */
export type WalkStop =
  | { readonly kind: "node_modules"; readonly dir: string }
  | { readonly kind: "not-a-path"; readonly filename: string }
  | { readonly kind: "package"; readonly pkg: PackageRecord }
  | { readonly kind: "root" }
  | { readonly kind: "unnamed-with-dependencies"; readonly file: string };

const DEPENDENCY_KEYS = [
  "dependencies",
  "devDependencies",
  "peerDependencies",
  "optionalDependencies",
  "workspaces",
];

function isJsonObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Reads a package.json, a leading byte order mark left out, as Node and npm
 * read it; a file that is no JSON object is a build error.
 */
export function readPackageJson(file: string): PackageJson {
  let json: unknown;

  try {
    json = JSON.parse(readFileSync(file, "utf8").replace(/^\uFEFF/u, ""));
  } catch {
    throw new Error(`dx-styles: ${file} is not valid JSON.`);
  }

  if (!isJsonObject(json)) {
    throw new Error(`dx-styles: ${file} does not hold a JSON object.`);
  }

  return json;
}

/** Point 1: the file of a WyW file name, without a query or a hash; null when it is no absolute path. */
export function fileOfFilename(filename: unknown): string | null {
  if (typeof filename !== "string" || filename.length === 0) {
    return null;
  }

  const file = filename.replace(/[?#].*$/su, "");
  return isAbsolute(file) ? file : null;
}

const stopOfDir = new Map<string, WalkStop>();

function walkFromDir(dir: string): WalkStop {
  const cached = stopOfDir.get(dir);
  if (cached !== undefined) {
    return cached;
  }

  let stop: WalkStop | null = null;

  if (basename(dir) === "node_modules") {
    stop = { dir, kind: "node_modules" };
  } else {
    const file = join(dir, "package.json");

    if (existsSync(file)) {
      const json = readPackageJson(file);

      if (typeof json.name === "string" && json.name.length > 0) {
        stop = { kind: "package", pkg: { dir, file, json, name: json.name } };
      } else if (DEPENDENCY_KEYS.some((key) => key in json)) {
        stop = { file, kind: "unnamed-with-dependencies" };
      }
      // An unnamed package.json that declares no dependencies (a marker such
      // as {"type":"module"}, or a sub-path stub) is passed.
    }

    if (stop === null) {
      const parent = dirname(dir);
      stop = parent === dir ? { kind: "root" } : walkFromDir(parent);
    }
  }

  stopOfDir.set(dir, stop);
  return stop;
}

/** Points 1 to 3: where the walk from a compiled file stops. */
export function walkFromFile(filename: unknown): WalkStop {
  const file = fileOfFilename(filename);

  if (file === null) {
    return { filename: String(filename), kind: "not-a-path" };
  }

  return walkFromDir(dirname(file));
}

/** The clause of an error that says where the walk stopped without a package. */
export function describeWalkStop(stop: WalkStop): string {
  switch (stop.kind) {
    case "not-a-path":
      return "it is not a file path";
    case "node_modules":
      return `the walk up from it reached the folder ${stop.dir} first`;
    case "unnamed-with-dependencies":
      return `its nearest package.json, ${stop.file}, declares dependencies but no "name"`;
    default:
      return `no package.json with a "name" is in its folder or above`;
  }
}

export interface FoundDependency {
  readonly dir: string;
  readonly file: string;
  readonly json: PackageJson;
  readonly via: "node_modules" | "pnp";
}

interface PnpLocator {
  readonly name: string;
  readonly reference: string;
}

interface PnpApi {
  findPackageLocator(path: string): PnpLocator | null;
  getPackageInformation(locator: PnpLocator): {
    readonly packageDependencies: ReadonlyMap<string, [string, string] | null | string>;
    readonly packageLocation: string;
  } | null;
}

type FindPnpApi = (path: string) => PnpApi | null;

let findPnpApi: FindPnpApi | null | undefined;

function withTrailingSlash(dir: string): string {
  return dir.endsWith("/") ? dir : `${dir}/`;
}

function pnpApiFor(dir: string): PnpApi | null {
  if (findPnpApi === undefined) {
    try {
      const nodeModule = createRequire(import.meta.url)("node:module") as {
        readonly findPnpApi?: FindPnpApi;
      };
      findPnpApi = typeof nodeModule.findPnpApi === "function" ? nodeModule.findPnpApi : null;
    } catch {
      findPnpApi = null;
    }
  }

  if (findPnpApi === null) {
    return null;
  }

  try {
    return findPnpApi(withTrailingSlash(dir)) ?? null;
  } catch {
    return null;
  }
}

const dependencyOf = new Map<string, FoundDependency | null>();

function findWithPnp(pnp: PnpApi, fromDir: string, name: string): FoundDependency | null {
  // No node_modules folder: the dependency's location comes from PnP's own
  // record of the package that declares it, peers its parent provides included.
  const locator = pnp.findPackageLocator(withTrailingSlash(fromDir));
  const reference = locator ? pnp.getPackageInformation(locator)?.packageDependencies.get(name) : null;

  if (reference === undefined || reference === null) {
    return null;
  }

  const dependency = Array.isArray(reference)
    ? { name: reference[0], reference: reference[1] }
    : { name, reference };
  const information = pnp.getPackageInformation(dependency);

  if (information === null) {
    return null;
  }

  const file = join(information.packageLocation, "package.json");
  return {
    dir: information.packageLocation.replace(/\/$/u, ""),
    file,
    json: readPackageJson(file),
    via: "pnp",
  };
}

function findInNodeModules(fromDir: string, name: string): FoundDependency | null {
  for (let dir = fromDir; ; dir = dirname(dir)) {
    if (basename(dir) !== "node_modules") {
      const file = join(dir, "node_modules", name, "package.json");

      if (existsSync(file)) {
        return { dir: dirname(file), file, json: readPackageJson(file), via: "node_modules" };
      }
    }

    if (dirname(dir) === dir) {
      return null;
    }
  }
}

/** Point 4: the package.json of a dependency, looked up from a folder; cached per folder and name. */
export function findDependency(fromDir: string, name: string): FoundDependency | null {
  const key = `${fromDir}\0${name}`;
  const cached = dependencyOf.get(key);

  if (cached !== undefined) {
    return cached;
  }

  const pnp = pnpApiFor(fromDir);
  const found = pnp === null ? findInNodeModules(fromDir, name) : findWithPnp(pnp, fromDir, name);
  dependencyOf.set(key, found);
  return found;
}

/** Point 5: the folder a base's own bases are looked up from. */
export function baseLookupDir(dependency: Pick<FoundDependency, "dir" | "via">): string {
  if (dependency.via === "pnp") {
    // PnP's virtual folders carry a base's peers; its real path would lose them.
    return dependency.dir;
  }

  try {
    return realpathSync(dependency.dir);
  } catch {
    return dependency.dir;
  }
}
