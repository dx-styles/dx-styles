import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, realpathSync } from "node:fs";
import { mkdir, mkdtemp, readdir, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, isAbsolute, join, relative, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { runInNewContext } from "node:vm";

import {
  type ArrayExpression,
  type AstService,
  type BaseAstNode,
  type BlockStatement,
  type BooleanLiteral,
  type CallExpression,
  expressionToCode,
  type Identifier,
  type MemberExpression,
  type NullLiteral,
  type NumericLiteral,
  type ObjectExpression,
  type ObjectProperty,
  type StringLiteral,
} from "@wyw-in-js/processor-utils";
import {
  disposeEvalBroker,
  EventEmitter,
  transform,
  TransformCacheCollection,
} from "@wyw-in-js/transform";

import { findDxStylesExplainPayload } from "../../processors/explain-schema.ts";
import { createValueNode } from "../../processors/serialization.ts";
import {
  createCssArtifact,
  createExplainArtifact,
  createRecipeRuntimeDefinition,
  createSlotRecipeRuntimeDefinition,
  readCssLayer,
  toCSSStyle,
} from "../../processors/shared.ts";
import {
  createDxStylesExplainIndex,
  createDxStylesExplainManifest,
  type DxStylesExplainManifest,
  formatDxStylesExplainReport,
} from "../../tooling/explain.ts";
import {
  assignVars,
  createRecipeStyleHandles,
  createSlotRecipeStyleHandles,
  createStyleHandle,
  createTheme,
  createTokenContract,
  css,
  cx,
  keyframes,
  recipe,
  slotRecipe,
  splitRecipeProps,
  splitSlotRecipeProps,
} from "../index";
import {
  compileRuntimeRecipeDefinition,
  DX_STYLES_DESCRIPTOR_KEY,
  STYLE_HANDLE_DESCRIPTOR_KIND,
} from "../internal";
import { createRuntimeRecipe } from "../runtime";
import { keyframes as testSupportKeyframes } from "../test-support";

interface PreevalRuntimeModule {
  readonly preevalCss: (...parts: readonly unknown[]) => unknown;
  readonly preevalRecipe: (config: unknown) => unknown;
}

interface StyleHandleDescriptorForTest {
  readonly className: string;
  readonly kind: typeof STYLE_HANDLE_DESCRIPTOR_KIND;
}

interface RootEntryModule {
  readonly createStyleHandle: (className: string) => object;
  readonly recipe: typeof recipe;
  readonly slotRecipe: typeof slotRecipe;
  readonly splitRecipeProps: typeof splitRecipeProps;
  readonly splitSlotRecipeProps: typeof splitSlotRecipeProps;
}

function isPreevalRuntimeModule(value: unknown): value is PreevalRuntimeModule {
  if (
    typeof value !== "object" ||
    value === null ||
    !("preevalCss" in value) ||
    !("preevalRecipe" in value)
  ) {
    return false;
  }

  return typeof value.preevalCss === "function" && typeof value.preevalRecipe === "function";
}

function isStyleHandleDescriptorForTest(value: unknown): value is StyleHandleDescriptorForTest {
  if (typeof value !== "object" || value === null || !("kind" in value)) {
    return false;
  }

  return (
    "className" in value &&
    value.kind === STYLE_HANDLE_DESCRIPTOR_KIND &&
    typeof value.className === "string"
  );
}

function isRootEntryModule(value: unknown): value is RootEntryModule {
  if (
    typeof value !== "object" ||
    value === null ||
    !("createStyleHandle" in value) ||
    !("recipe" in value) ||
    !("slotRecipe" in value) ||
    !("splitRecipeProps" in value) ||
    !("splitSlotRecipeProps" in value)
  ) {
    return false;
  }

  return (
    typeof value.createStyleHandle === "function" &&
    typeof value.recipe === "function" &&
    typeof value.slotRecipe === "function" &&
    typeof value.splitRecipeProps === "function" &&
    typeof value.splitSlotRecipeProps === "function"
  );
}

function loadPreevalRuntime(): PreevalRuntimeModule {
  const packageRequire = createRequire(import.meta.url);
  const runtimeModule: unknown = packageRequire(
    join(process.cwd(), "preeval-runtime.ts"),
  );

  assert.ok(isPreevalRuntimeModule(runtimeModule));
  return runtimeModule;
}

function resolveImport(specifier: string, importer: string): Promise<null | string> {
  try {
    const scopedRequire = createRequire(importer);
    return Promise.resolve(scopedRequire.resolve(specifier));
  } catch {
    return Promise.resolve(null);
  }
}

function assertSerializableStyleHandle(value: object, expectedClassName: string): void {
  const descriptor = Object.getOwnPropertyDescriptor(value, DX_STYLES_DESCRIPTOR_KEY);

  if (descriptor === undefined) {
    throw new Error("Expected style handle descriptor to exist.");
  }

  assert.equal(descriptor.configurable, false);
  assert.equal(descriptor.enumerable, true);
  assert.equal(descriptor.writable, false);

  const descriptorValue: unknown = descriptor.value;
  assert.ok(isStyleHandleDescriptorForTest(descriptorValue));
  assert.equal(descriptorValue.className, expectedClassName);
  assert.equal(Object.isFrozen(descriptorValue), true);
  assert.equal(Object.isFrozen(value), true);
  assert.deepEqual(Object.keys(value), [DX_STYLES_DESCRIPTOR_KEY]);
  assert.equal(
    JSON.stringify(value),
    `{"${DX_STYLES_DESCRIPTOR_KEY}":{"className":"${expectedClassName}","kind":"${STYLE_HANDLE_DESCRIPTOR_KIND}"}}`,
  );
}

async function runWywTransform(
  source: string,
  fixtureName: string,
  options: {
    readonly outputMetadata?: boolean;
    readonly displayName?: boolean;
    readonly minifyClassNames?: boolean;
    readonly evalStrategy?: "execute" | "hybrid" | "static";
    readonly eventEmitter?: EventEmitter;
    readonly layer?: string;
    readonly output?: "atomic" | "semantic";
    readonly cascade?: Record<string, unknown>;
    readonly prefixer?: boolean;
    readonly preprocessor?: "none" | "stylis" | ((selector: string, cssText: string) => string);
    /** Plugin options next to the dx-styles ones, as a WyW config file gives them. */
    readonly pluginOptions?: Record<string, unknown>;
    readonly classNameSlug?: string | ((hash: string, title: string) => string);
    readonly root?: string;
  } = {},
) {
  const filename = isAbsolute(fixtureName)
    ? fixtureName
    : join(process.cwd(), "src/__tests__/fixtures", fixtureName);
  const cache = new TransformCacheCollection();

  try {
    return await transform(
      {
        cache,
        eventEmitter: options.eventEmitter,
        options: {
          filename,
          root: options.root ?? process.cwd(),
          ...(options.prefixer === undefined ? {} : { prefixer: options.prefixer }),
          ...(options.preprocessor === undefined ? {} : { preprocessor: options.preprocessor }),
          pluginOptions: {
            ...options.pluginOptions,
            configFile: false,
            displayName: options.displayName ?? true,
            ...(options.evalStrategy === undefined
              ? {}
              : { eval: { strategy: options.evalStrategy } }),
            importOverrides: {
              "./preeval-runtime.js": { unknown: "allow" },
            },
            processors: {
              dxStyles: {
                minifyClassNames: options.minifyClassNames ?? false,
                ...(options.layer === undefined ? {} : { layer: options.layer }),
                ...(options.output === undefined ? {} : { output: options.output }),
                ...(options.cascade === undefined ? {} : { cascade: options.cascade }),
              },
            },
            // The explicit slug that reproduces WyW's unsalted names turns the
            // default salt off; a test that sets its own classNameSlug keeps it.
            classNameSlug:
              options.classNameSlug ?? ((options.displayName ?? true) ? "[title]_[hash]" : "[hash]"),
            outputMetadata: options.outputMetadata ?? false,
            features: {
              happyDOM: false,
            },
          },
        },
      },
      source,
      resolveImport,
    );
  } finally {
    disposeEvalBroker(cache);
  }
}

function extractCssSelectors(cssText: string): string[] {
  return Array.from(cssText.matchAll(/\.([^{\s,]+)\s*\{/gu), (match) => match[1]);
}

function runSharedLibraryBuild(packageRoot: string) {
  execFileSync("bunx", ["vite", "build", "--config", join(process.cwd(), "vite-lib-build.ts")], {
    cwd: packageRoot,
    encoding: "utf8",
    env: {
      ...process.env,
      SHARED_LIB_BUILD_PACKAGE_ROOT: packageRoot,
    },
  });
}

async function linkDxStylesFixtureDependency(packageRoot: string) {
  const dxStylesPackageRoot = process.cwd();
  const modulesRoot = join(packageRoot, "node_modules");

  await mkdir(modulesRoot, { recursive: true });
  await symlink(dxStylesPackageRoot, join(modulesRoot, "dx-styles"), "junction");
}

function resolvePackageExportWithNode(
  packageRoot: string,
  specifier: string,
  conditions: readonly string[],
): string {
  const nodeBinary = process.env.WYW_NODE_BINARY ?? "node";
  const importer = join(packageRoot, "src", "index.ts");
  const script = `
    const fs = require("node:fs");
    const path = require("node:path");
    const Module = require("node:module");
    const input = JSON.parse(fs.readFileSync(0, "utf8"));
    const parent = {
      id: input.importer,
      filename: input.importer,
      paths: Module._nodeModulePaths(path.dirname(input.importer)),
    };
    const options = input.conditions.length > 0
      ? { conditions: new Set(input.conditions) }
      : undefined;
    process.stdout.write(Module._resolveFilename(input.specifier, parent, false, options));
  `;

  return execFileSync(nodeBinary, ["-e", script], {
    encoding: "utf8",
    input: JSON.stringify({ conditions, importer, specifier }),
  }).trim();
}

async function collectFiles(dir: string): Promise<string[]> {
  const entries = await readdir(dir, { withFileTypes: true });
  const nestedFiles = await Promise.all(
    entries.map(async (entry) => {
      const fullPath = join(dir, entry.name);

      if (entry.isDirectory()) {
        return collectFiles(fullPath);
      }

      return [fullPath];
    }),
  );

  return nestedFiles.flat();
}

async function importBuiltModule<TModule extends object>(
  packageRoot: string,
  relativeModulePath: string,
  isModule: (value: unknown) => value is TModule,
): Promise<TModule> {
  const distRoot = join(packageRoot, "dist");
  const evalRoot = join(packageRoot, ".tmp-eval");
  const dxStylesEntryPath = resolve(process.cwd(), "dist/index.js");
  const dxStylesRuntimeEntryPath = resolve(process.cwd(), "dist/runtime/index.js");

  await rm(evalRoot, { force: true, recursive: true });
  await mkdir(evalRoot, { recursive: true });

  const distFiles = await collectFiles(distRoot);

  await Promise.all(
    distFiles
      .filter((filePath) => filePath.endsWith(".js"))
      .map(async (modulePath) => {
        const relativePath = relative(distRoot, modulePath);
        const targetPath = resolve(evalRoot, relativePath);
        const toRelativeModuleSpecifier = (targetFilePath: string) => {
          const relativePathFromTarget = relative(dirname(targetPath), targetFilePath).replaceAll(
            "\\",
            "/",
          );
          return relativePathFromTarget.startsWith(".")
            ? relativePathFromTarget
            : `./${relativePathFromTarget}`;
        };
        const sanitizedCode = (await readFile(modulePath, "utf8"))
          .replace(/^import\s*["'][^"']+\.css["'];\n?/gmu, "")
          .replace(
            /from\s*["']dx-styles\/runtime["']/gmu,
            `from ${JSON.stringify(toRelativeModuleSpecifier(dxStylesRuntimeEntryPath))}`,
          )
          .replace(
            /from\s*["']dx-styles["']/gmu,
            `from ${JSON.stringify(toRelativeModuleSpecifier(dxStylesEntryPath))}`,
          )
          .replace(/\n?\/\/# sourceMappingURL=.*$/gmu, "\n");

        await mkdir(dirname(targetPath), { recursive: true });
        await writeFile(targetPath, sanitizedCode);
      }),
  );

  const moduleNamespace: unknown = await import(
    `${pathToFileURL(join(evalRoot, relativeModulePath)).href}?t=${Date.now()}-${Math.random()}`
  );
  assert.ok(isModule(moduleNamespace));
  return moduleNamespace;
}

interface DxStylesPackageJson {
  readonly exports: Record<
    string,
    {
      readonly bun?: string;
      readonly default?: string;
      readonly import?: string;
      readonly require?: string;
      readonly types?: string;
      readonly "wyw-in-js"?: string;
    }
  >;
  readonly files: readonly string[];
  readonly "wyw-in-js": {
    readonly tags: Record<string, string>;
  };
}

interface WorkspaceTsConfig {
  readonly compilerOptions?: {
    readonly paths?: Record<string, readonly string[]>;
  };
}

interface BuiltClassNameModule {
  readonly className: string;
}

interface BuiltBaseModule {
  readonly base: string;
}

interface WywTestDiagnostic {
  readonly category: string;
  readonly filename: string;
  readonly message: string;
  readonly severity: string;
  readonly start: unknown;
}

function expectPresent<TValue>(value: TValue, message: string): NonNullable<TValue> {
  if (value == null) {
    throw new Error(message);
  }

  return value;
}

class StyleInstance {
  readonly color: string;

  constructor(color: string) {
    this.color = color;
  }
}

function evaluateInNewContext(source: string): unknown {
  return runInNewContext(source);
}

function createTestIdentifier(name: string): Identifier {
  return { name, type: "Identifier" };
}

function createTestAstService(): AstService {
  return {
    addDefaultImport(_source, nameHint = "defaultImport") {
      return createTestIdentifier(nameHint);
    },
    addNamedImport(name, _source, nameHint = name) {
      return createTestIdentifier(nameHint);
    },
    arrayExpression(elements): ArrayExpression {
      return { elements, type: "ArrayExpression" };
    },
    arrowFunctionExpression(params, body) {
      return { body, params, type: "ArrowFunctionExpression" };
    },
    blockStatement(body: BaseAstNode[]): BlockStatement {
      return { body, type: "BlockStatement" };
    },
    booleanLiteral(value): BooleanLiteral {
      return { type: "BooleanLiteral", value };
    },
    callExpression(callee, args): CallExpression {
      return { arguments: args, callee, type: "CallExpression" };
    },
    identifier: createTestIdentifier,
    memberExpression(object, property, computed = false): MemberExpression {
      return { computed, object, property, type: "MemberExpression" };
    },
    nullLiteral(): NullLiteral {
      return { type: "NullLiteral" };
    },
    numericLiteral(value): NumericLiteral {
      return { type: "NumericLiteral", value };
    },
    objectExpression(properties): ObjectExpression {
      return { properties, type: "ObjectExpression" };
    },
    objectProperty(key, value): ObjectProperty {
      return { key, type: "ObjectProperty", value };
    },
    stringLiteral(value): StringLiteral {
      return { type: "StringLiteral", value };
    },
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isStringRecordForTest(value: unknown): value is Record<string, string> {
  return isRecord(value) && Object.values(value).every((entry) => typeof entry === "string");
}

function isRuntimeVariantClassMapForTest(
  value: unknown,
): value is Record<string, Record<string, string>> {
  return isRecord(value) && Object.values(value).every(isStringRecordForTest);
}

function isRuntimeRecipeDefinitionForTest(
  value: unknown,
): value is Parameters<typeof createRuntimeRecipe>[0] {
  return (
    isRecord(value) &&
    (value.baseClassName === undefined || typeof value.baseClassName === "string") &&
    Array.isArray(value.compoundVariants) &&
    value.compoundVariants.every(
      (entry) =>
        isRecord(entry) &&
        typeof entry.className === "string" &&
        isStringRecordForTest(entry.matches),
    ) &&
    isStringRecordForTest(value.defaultVariants) &&
    Array.isArray(value.variantOrder) &&
    value.variantOrder.every((entry) => typeof entry === "string") &&
    isRuntimeVariantClassMapForTest(value.variants)
  );
}

function isWywTestDiagnostic(value: unknown): value is WywTestDiagnostic {
  return (
    isRecord(value) &&
    typeof value.category === "string" &&
    typeof value.filename === "string" &&
    typeof value.message === "string" &&
    typeof value.severity === "string" &&
    "start" in value
  );
}

function readWywTestDiagnostics(value: unknown): WywTestDiagnostic[] {
  if (value === undefined) {
    return [];
  }

  assert.ok(Array.isArray(value));
  assert.ok(value.every(isWywTestDiagnostic));
  return value;
}

function supportsWywOutputMetadata(): boolean {
  const packageRequire = createRequire(import.meta.url);
  const wywTransformModule: unknown = packageRequire("@wyw-in-js/transform");

  return (
    isRecord(wywTransformModule) && typeof wywTransformModule.createTransformManifest === "function"
  );
}

function isStylePartObject(value: unknown): value is Parameters<typeof css>[0] {
  return isRecord(value);
}

function isBuiltClassNameModule(value: unknown): value is BuiltClassNameModule {
  return isRecord(value) && typeof value.className === "string";
}

function isBuiltBaseModule(value: unknown): value is BuiltBaseModule {
  return isRecord(value) && typeof value.base === "string";
}

function readOwnStringProperty(value: object, key: string): string {
  const descriptor = Object.getOwnPropertyDescriptor(value, key);

  assert.ok(descriptor, `Expected own property "${key}".`);
  const propertyValue: unknown = descriptor.value;
  if (typeof propertyValue !== "string") {
    throw new Error(`Expected own property "${key}" to be a string.`);
  }
  return propertyValue;
}

function isDxStylesPackageJson(value: unknown): value is DxStylesPackageJson {
  if (!isRecord(value)) {
    return false;
  }

  if (!Array.isArray(value.files) || !value.files.every((entry) => typeof entry === "string")) {
    return false;
  }

  if (!isRecord(value.exports)) {
    return false;
  }

  if (
    !isRecord(value["wyw-in-js"]) ||
    !isRecord(value["wyw-in-js"].tags) ||
    !Object.values(value["wyw-in-js"].tags).every((entry) => typeof entry === "string")
  ) {
    return false;
  }

  return Object.values(value.exports).every(
    (entry) =>
      isRecord(entry) &&
      (entry.bun === undefined || typeof entry.bun === "string") &&
      (entry.default === undefined || typeof entry.default === "string") &&
      (entry.import === undefined || typeof entry.import === "string") &&
      (entry.require === undefined || typeof entry.require === "string") &&
      (entry.types === undefined || typeof entry.types === "string") &&
      (entry["wyw-in-js"] === undefined || typeof entry["wyw-in-js"] === "string"),
  );
}

function testRuntimeHelpers() {
  assert.equal(cx("alpha beta", undefined, "beta gamma", false, "alpha"), "alpha beta gamma");

  assert.throws(
    // @ts-expect-error Intentional runtime validation check.
    () => css("foo"),
    /previously declared css\(\) results/u,
  );

  assert.throws(
    // @ts-expect-error Intentional runtime validation check.
    () => css(123),
    /style objects and previously declared css\(\) results/u,
  );

  assert.throws(
    // @ts-expect-error Intentional runtime validation check.
    () => css(new Date()),
    /style objects and previously declared css\(\) results/u,
  );

  assert.throws(() => {
    // @ts-expect-error Intentional runtime validation check.
    return css(new String("foo"));
  }, /style objects and previously declared css\(\) results/u);

  assert.throws(() => {
    // @ts-expect-error Intentional runtime validation check.
    return css(new Number(1));
  }, /style objects and previously declared css\(\) results/u);

  assert.throws(
    // @ts-expect-error Intentional runtime validation check.
    () => css(new StyleInstance("red")),
    /style objects and previously declared css\(\) results/u,
  );

  assert.throws(
    () => css({ __dxStyles: { kind: "css" } }),
    /style objects and previously declared css\(\) results/u,
  );

  assert.throws(
    () => css({ __dxStyles: { kind: "css", style: undefined } }),
    /style objects and previously declared css\(\) results/u,
  );

  assert.match(css({ $rtl: true, paddingLeft: "4px" }), /^dxs_/u);

  const nestedStyleHandle = createStyleHandle("public_button_root");
  assert.throws(
    () =>
      css({
        // @ts-expect-error Intentional runtime validation check.
        color: nestedStyleHandle,
      }),
    /style property "color" cannot reference a style handle/u,
  );

  assert.throws(
    () =>
      css({
        // @ts-expect-error Intentional runtime validation check.
        color: [nestedStyleHandle],
      }),
    /style property "color" cannot use non-primitive array values/u,
  );

  // Interpolating an object into a selector key stringifies it to
  // "[object Object]"; the same guard protects build-time extraction.
  assert.throws(
    () =>
      css({
        ".[object Object] &": {
          color: "blue",
        },
      }),
    /class values cannot be interpolated into selector keys/u,
  );

  assert.throws(
    () =>
      css({
        "&:hover": {
          __dxStyles: {},
        },
      }),
    /style property "&:hover" cannot embed a css\(\)\/recipe\(\)\/createTheme\(\) result/u,
  );

  assert.throws(
    () =>
      css({
        // @ts-expect-error Intentional runtime validation check.
        $rtl: false,
        color: "blue",
      }),
    /dx-styles \$rtl marker only accepts true\./u,
  );

  assert.throws(
    () =>
      css({
        // @ts-expect-error Intentional runtime validation check.
        color: true,
      }),
    /dx-styles style property "color" cannot be true/u,
  );

  const crossRealmStyle = evaluateInNewContext('({ color: "blue" })');
  assert.ok(isStylePartObject(crossRealmStyle));
  assert.equal(css(crossRealmStyle), css({ color: "blue" }));

  assert.throws(
    // @ts-expect-error Intentional runtime validation check.
    () => createTokenContract({ color: { accent: null } }),
    /requires a non-empty prefix/u,
  );

  const contract = createTokenContract(
    {
      color: {
        accent: null,
        muted: null,
      },
      size: {
        rowHeight: null,
      },
    },
    { prefix: "runtime-contract" },
  );

  assert.deepEqual(
    assignVars(contract, {
      color: {
        accent: "#f00",
      },
      size: {
        rowHeight: "32px",
      },
    }),
    {
      [contract.color.accent.slice(4, -1)]: "#f00",
      [contract.size.rowHeight.slice(4, -1)]: "32px",
    },
  );

  const specialContract = createTokenContract(Object.fromEntries([["__proto__", null]]), {
    prefix: "runtime-special-contract",
  });
  const specialContractValue = readOwnStringProperty(specialContract, "__proto__");

  assert.equal(specialContractValue, "var(--runtime-special-contract-__proto__)");
  assert.deepEqual(assignVars(specialContract, Object.fromEntries([["__proto__", "#f00"]])), {
    "--runtime-special-contract-__proto__": "#f00",
  });

  assert.match(
    createTheme(
      createTokenContract(
        {
          surface: {
            default: null,
          },
        },
        { prefix: "theme-contract" },
      ),
      {
        surface: {
          default: "#fff",
        },
      },
    ),
    /^dxt_/u,
  );

  const runtimeThemeContract = createTokenContract(
    {
      color: {
        accent: null,
        muted: null,
      },
    },
    { prefix: "runtime-theme" },
  );
  const partialThemeValues = {
    color: {
      accent: "#f00",
    },
  };

  assert.throws(() => {
    // @ts-expect-error Intentional runtime validation check.
    return createTheme(runtimeThemeContract, partialThemeValues);
  }, /Missing value for "color\.muted"\./u);

  assert.throws(() => {
    // @ts-expect-error Intentional runtime validation check.
    return createTheme(runtimeThemeContract, "oops");
  }, /theme values must be an object\./u);

  const checkbox = slotRecipe({
    base: {
      control: {
        display: "inline-flex",
      },
      root: {
        alignItems: "center",
        display: "inline-flex",
      },
    },
    defaultVariants: {
      size: "md",
    },
    slots: ["root", "control", "label"] as const,
    variants: {
      size: {
        md: {
          control: {
            width: 16,
          },
          label: {
            fontSize: 14,
          },
        },
        sm: {
          control: {
            width: 12,
          },
          label: {
            fontSize: 12,
          },
        },
      },
    },
  });

  const medium = checkbox();
  const small = checkbox({ size: "sm" });

  assert.deepEqual(Object.keys(medium), ["root", "control", "label"]);
  assert.match(medium.root, /^dxs_/u);
  assert.match(medium.control, /^dxs_/u);
  assert.match(medium.label, /^dxs_/u);
  assert.notEqual(small.control, medium.control);
  assert.equal(small.root, medium.root);

  const runtimeRecipe = createRuntimeRecipe(
    compileRuntimeRecipeDefinition({
      base: {
        display: "inline-flex",
      },
      defaultVariants: {
        size: "md",
      },
      variants: {
        size: {
          md: {
            width: 16,
          },
          sm: {
            width: 12,
          },
        },
      },
    }),
  );

  assert.equal(runtimeRecipe({ size: undefined }), runtimeRecipe());

  const toggle = recipe({
    base: {
      display: "inline-flex",
    },
    compoundVariants: [
      {
        checked: true,
        css: {
          fontWeight: 700,
        },
      },
    ],
    defaultVariants: {
      checked: true,
    },
    variants: {
      checked: {
        true: {
          color: "green",
        },
      },
    },
  });
  const toggleOffClassName = toggle({ checked: false });
  const toggleOnClassName = toggle({ checked: true });

  assert.equal(toggleOffClassName.split(/\s+/u).filter(Boolean).length, 1);
  assert.equal(toggleOnClassName.split(/\s+/u).filter(Boolean).length, 3);
  assert.equal(toggleOnClassName, toggle());
  assert.equal(toggleOnClassName, toggle({ checked: "true" }));

  const booleanSlotRecipe = slotRecipe({
    slots: ["root"] as const,
    variants: {
      checked: {
        false: {
          root: {
            color: "gray",
          },
        },
        true: {
          root: {
            color: "green",
          },
        },
      },
    },
  });
  const booleanSlotOffClassName = booleanSlotRecipe({ checked: false }).root;
  const booleanSlotOnClassName = booleanSlotRecipe({ checked: true }).root;

  assert.notEqual(booleanSlotOffClassName, booleanSlotOnClassName);
  assert.equal(booleanSlotOffClassName, booleanSlotRecipe({ checked: "false" }).root);
  assert.equal(booleanSlotOnClassName, booleanSlotRecipe({ checked: "true" }).root);

  const specialAxis = "__proto__";
  const recipeWithSpecialAxis = recipe({
    compoundVariants: [
      {
        [specialAxis]: "active",
        css: {
          fontWeight: 700,
        },
      },
    ],
    defaultVariants: {
      [specialAxis]: "active",
    },
    variants: {
      [specialAxis]: {
        active: {
          color: "blue",
        },
      },
    },
  });
  const recipeWithSpecialAxisClassName = recipeWithSpecialAxis();

  assert.equal(recipeWithSpecialAxisClassName.split(/\s+/u).filter(Boolean).length, 2);
  assert.equal(recipeWithSpecialAxisClassName, recipeWithSpecialAxis({ [specialAxis]: "active" }));

  const slotRecipeWithSpecialSlot = slotRecipe({
    base: {
      [specialAxis]: {
        color: "blue",
      },
    },
    slots: [specialAxis] as const,
  });
  const slotRecipeWithSpecialSlotClassNames = slotRecipeWithSpecialSlot();

  assert.equal(Object.hasOwn(slotRecipeWithSpecialSlotClassNames, "__proto__"), true);
  assert.match(readOwnStringProperty(slotRecipeWithSpecialSlotClassNames, "__proto__"), /^dxs_/u);

  assert.throws(() => {
    return recipe({
      // @ts-expect-error Intentional runtime validation check.
      base: 0,
      variants: {},
    });
  }, /style objects and previously declared css\(\) results/u);

  assert.throws(() => {
    return recipe({
      variants: {
        size: {
          md: {
            color: "blue",
          },
        },
      },
      compoundVariants: [
        {
          // @ts-expect-error Intentional runtime validation check.
          size: 123,
          css: {
            color: "blue",
          },
        },
      ],
    });
  }, /compound variant #0 (?:must include css and string or boolean match values|requires string or boolean match values)/u);

  assert.throws(() => {
    return recipe({
      variants: {
        size: {
          md: {
            color: "blue",
          },
        },
      },
      compoundVariants: [
        {
          // @ts-expect-error Intentional runtime validation check.
          siz: "md",
          css: {
            color: "blue",
          },
        },
      ],
    });
  }, /unknown variant axis "siz"/u);

  assert.throws(() => {
    return slotRecipe({
      slots: ["root"] as const,
      base: {
        // @ts-expect-error Intentional runtime validation check.
        root: 0,
      },
    });
  }, /style objects and previously declared css\(\) results/u);

  assert.throws(() => {
    return slotRecipe({
      slots: ["root"] as const,
      base: {
        // @ts-expect-error Intentional runtime validation check.
        root: new Date(),
      },
    });
  }, /style objects and previously declared css\(\) results/u);

  assert.throws(() => {
    return slotRecipe({
      slots: ["root"] as const,
      base: {
        // @ts-expect-error Intentional runtime validation check.
        body: {
          color: "blue",
        },
      },
    });
  }, /slotRecipe\(\) base references unknown slot "body"/u);

  assert.throws(() => {
    return slotRecipe({
      slots: ["root"] as const,
      variants: {
        size: {
          md: {
            // @ts-expect-error Intentional runtime validation check.
            body: {
              color: "blue",
            },
          },
        },
      },
    });
  }, /slotRecipe\(\) variant "size\.md" references unknown slot "body"/u);

  assert.throws(() => {
    return slotRecipe({
      compoundVariants: [
        {
          css: {
            // @ts-expect-error Intentional runtime validation check.
            body: {
              color: "blue",
            },
          },
          size: "md",
        },
      ],
      slots: ["root"] as const,
      variants: {
        size: {
          md: {
            root: {
              color: "blue",
            },
          },
        },
      },
    });
  }, /slotRecipe\(\) compound variant #0 css references unknown slot "body"/u);
}

function testCxKeepsLastAtomPerKey() {
  const tokensOf = (className: string) => className.split(" ").sort();

  // Literal atoms of the documented shape `dx-<key>_<value>`: keys `0a` and `0b`
  // are table property codes, `0a1234567` adds a condition code, `z1234567` is a
  // hashed property code.
  assert.deepEqual(
    tokensOf(cx("dx-0a_aaaaaaaa dx-0b_bbbbbbbb", "dx-0a_cccccccc")),
    ["dx-0a_cccccccc", "dx-0b_bbbbbbbb"],
  );
  assert.deepEqual(
    tokensOf(cx("dx-0a_aaaaaaaa", "dx-0a1234567_bbbbbbbb", "dx-z1234567_cccccccc")),
    ["dx-0a1234567_bbbbbbbb", "dx-0a_aaaaaaaa", "dx-z1234567_cccccccc"],
  );
  assert.deepEqual(
    tokensOf(cx("dx-z1234567_aaaaaaaa", "dx-z1234567abcdefg_bbbbbbbb", "dx-z1234567_cccccccc")),
    ["dx-z1234567_cccccccc", "dx-z1234567abcdefg_bbbbbbbb"],
  );
  assert.equal(cx("dx-0a_aaaaaaaa", "dx-0a_aaaaaaaa"), "dx-0a_aaaaaaaa");

  // Class names of the semantic model sit next to atoms and are never dropped.
  assert.deepEqual(tokensOf(cx("button_abc dx-0a_aaaaaaaa", "button_abc dx-0a_cccccccc")), [
    "button_abc",
    "dx-0a_cccccccc",
  ]);
  assert.equal(cx("a b", "b c", false, null, undefined), "a b c");

  // Tokens that only look close to an atom are ordinary class names.
  assert.equal(cx("dx-0a_short", "dx-0a_other"), "dx-0a_short dx-0a_other");
  assert.equal(cx("dx-za_aaaaaaaa", "dx-za_bbbbbbbb"), "dx-za_aaaaaaaa dx-za_bbbbbbbb");
  assert.equal(cx("dx-0A_aaaaaaaa", "dx-0A_bbbbbbbb"), "dx-0A_aaaaaaaa dx-0A_bbbbbbbb");
  assert.equal(cx("dx-0a12_aaaaaaaa", "dx-0a12_bbbbbbbb"), "dx-0a12_aaaaaaaa dx-0a12_bbbbbbbb");

  // css() composes style handles by the same rule: a handle given again wins.
  const red = createStyleHandle("dx-0a_aaaaaaaa");
  const blue = createStyleHandle("dx-0a_bbbbbbbb");
  assert.equal(css(red, blue, red), "dx-0a_aaaaaaaa");
  assert.equal(css(blue, red, blue), "dx-0a_bbbbbbbb");
}

function testRuntimeKeyframes() {
  const name = keyframes({
    from: { opacity: 0, transform: "rotate(0deg)" },
    to: { opacity: 1, transform: "rotate(360deg)" },
  });

  assert.match(name, /^dxk_[0-9a-z]+$/u);

  // Deterministic from content; property order does not matter.
  assert.equal(
    keyframes({
      to: { transform: "rotate(360deg)", opacity: 1 },
      from: { transform: "rotate(0deg)", opacity: 0 },
    }),
    name,
  );
  assert.notEqual(keyframes({ from: { opacity: 0 } }), name);
  assert.equal(
    testSupportKeyframes({
      from: { opacity: 0, transform: "rotate(0deg)" },
      to: { opacity: 1, transform: "rotate(360deg)" },
    }),
    name,
  );

  // Fallback arrays and unitless numbers are ordinary declaration values.
  assert.match(keyframes({ from: { opacity: [0, "0%"], zIndex: 2 } }), /^dxk_[0-9a-z]+$/u);

  // An animation name is a value, not a class: css() rejects it as a part.
  assert.throws(
    // @ts-expect-error Intentional runtime validation check.
    () => css(name),
    /previously declared css\(\) results/u,
  );

  assert.throws(
    // @ts-expect-error Intentional runtime validation check.
    () => keyframes("spin"),
    /dx-styles keyframes\(\) requires a statically analyzable keyframes object\./u,
  );

  assert.throws(
    // @ts-expect-error Intentional runtime validation check.
    () => keyframes({ from: "red" }),
    /dx-styles keyframes\(\) frame "from" must be a plain style object of declarations\./u,
  );

  assert.throws(
    () =>
      keyframes({
        // @ts-expect-error Intentional runtime validation check.
        from: { "&:hover": { color: "red" } },
      }),
    /dx-styles keyframes\(\) frame "from" cannot contain nested selectors \("&:hover"\)\./u,
  );

  assert.throws(
    () => keyframes({ $rtl: { transform: "none" } }),
    /dx-styles keyframes\(\) does not support the \$rtl marker inside frames\./u,
  );

  assert.throws(
    () =>
      keyframes({
        // @ts-expect-error Intentional runtime validation check.
        from: { $noflip: true },
      }),
    /dx-styles keyframes\(\) does not support the \$noflip marker inside frames\./u,
  );

  assert.throws(
    () =>
      keyframes({
        // @ts-expect-error Intentional runtime validation check.
        from: { transform: [{}] },
      }),
    /dx-styles keyframes\(\) frame "from" property "transform" cannot use non-primitive array values\./u,
  );

  assert.throws(
    () =>
      keyframes({
        // @ts-expect-error Intentional runtime validation check.
        from: { __dxStyles: { kind: "css" } },
      }),
    /dx-styles keyframes\(\) frame "from" must be a plain style object of declarations\./u,
  );

  // Falsy declaration values are dropped before hashing — part of the name
  // contract the build-time processor twin must reproduce byte-for-byte.
  assert.equal(
    keyframes({ from: { color: undefined, opacity: 0 } }),
    keyframes({ from: { opacity: 0 } }),
  );

  assert.throws(
    () =>
      keyframes({
        // eslint-disable-next-line @typescript-eslint/no-base-to-string -- Intentional: an interpolated object stringifies to "[object Object]", which is exactly what this guard rejects.
        from: { [`color${String({})}`]: "red" },
      }),
    /dx-styles keyframes\(\) key "color\[object Object\]" contains "\[object Object\]"/u,
  );

  assert.throws(
    () =>
      keyframes({
        // @ts-expect-error Intentional runtime validation check.
        from: { opacity: true },
      }),
    /dx-styles keyframes\(\) frame "from" property "opacity" must be a primitive or primitive array\./u,
  );

  assert.throws(
    () => keyframes({ from: { opacity: Number.NaN } }),
    /dx-styles keyframes\(\) frame "from" property "opacity" must use finite numbers\./u,
  );

  assert.throws(
    () => keyframes({ from: { opacity: [0, Number.POSITIVE_INFINITY] } }),
    /dx-styles keyframes\(\) frame "from" property "opacity" must use finite numbers\./u,
  );
}

function testRuntimeStyleHandles() {
  const button = recipe({
    base: {
      color: "red",
    },
    variants: {
      size: {
        small: {
          fontSize: "12px",
        },
      },
    },
  });
  const buttonHandles = createRecipeStyleHandles(button);
  const rootClassName = button().split(/\s+/u)[0];

  assertSerializableStyleHandle(buttonHandles.root, rootClassName);
  assert.equal(css(buttonHandles.root), rootClassName);
  const extendedButtonClassName = css(buttonHandles.root, { minHeight: "24px" });
  const extendedButtonTokens = extendedButtonClassName.split(/\s+/u);
  assert.equal(extendedButtonClassName.startsWith(`${rootClassName} `), true);

  const nestedButtonClassName = css(extendedButtonClassName, { borderWidth: "1px" });
  const nestedButtonTokens = nestedButtonClassName.split(/\s+/u);
  assert.equal(nestedButtonClassName.startsWith(`${rootClassName} `), true);
  assert.equal(nestedButtonTokens.includes(extendedButtonTokens[1]), false);

  const checkbox = slotRecipe({
    slots: ["root", "control"] as const,
    base: {
      root: {
        display: "inline-flex",
      },
      control: {
        width: "16px",
      },
    },
  });
  const checkboxHandles = createSlotRecipeStyleHandles(checkbox);
  const checkboxClassNames = checkbox();
  const checkboxRootHandle = expectPresent(
    checkboxHandles.slots.root,
    "Expected checkbox root handle.",
  );
  const checkboxControlHandle = expectPresent(
    checkboxHandles.slots.control,
    "Expected checkbox control handle.",
  );

  assertSerializableStyleHandle(checkboxRootHandle, checkboxClassNames.root);
  assert.equal(css(checkboxRootHandle), checkboxClassNames.root);
  assert.equal(css(checkboxControlHandle), checkboxClassNames.control);

  const unstyledSlotRecipe = slotRecipe({
    slots: ["root", "control", "measure"] as const,
    base: {
      root: {
        display: "inline-flex",
      },
      control: {
        width: "16px",
      },
    },
    variants: {
      size: {
        small: {
          measure: {
            opacity: 0,
          },
        },
      },
    },
  });
  const unstyledHandles = createSlotRecipeStyleHandles(unstyledSlotRecipe);

  assert.equal("measure" in unstyledHandles.slots, false);
  assert.ok("measure" in unstyledHandles.variants.size.small);

  const externalHandle = createStyleHandle("external_root");
  assertSerializableStyleHandle(externalHandle, "external_root");

  const externalWrapperClassName = css(externalHandle, { color: "blue" });
  const nestedExternalWrapperClassName = css(externalWrapperClassName, {
    backgroundColor: "white",
  });

  assert.equal(nestedExternalWrapperClassName.startsWith("external_root "), true);
}

function testRecipePropSplitting() {
  const button = recipe({
    variants: {
      appearance: {
        ghost: {
          color: "blue",
        },
        primary: {
          color: "white",
        },
      },
      size: {
        large: {
          minHeight: 40,
        },
        small: {
          minHeight: 28,
        },
      },
    },
  });
  const metadataKey = Symbol("metadata");
  const props = {
    appearance: "ghost" as const,
    className: "consumer",
    disabled: true,
    size: undefined,
    [metadataKey]: "metadata",
  };

  Object.defineProperty(props, "hidden", {
    enumerable: false,
    value: "hidden",
  });

  const { otherProps, variantProps } = splitRecipeProps(button, props);

  assert.deepEqual(variantProps, {
    appearance: "ghost",
    size: undefined,
  });
  assert.deepEqual(otherProps, {
    className: "consumer",
    disabled: true,
    [metadataKey]: "metadata",
  });
  assert.equal(Object.hasOwn(variantProps, "size"), true);
  assert.equal(Object.hasOwn(otherProps, "hidden"), false);
  assert.equal(props.appearance, "ghost");
  assert.match(button(variantProps), /^dxs_/u);

  const specialAxis = "__proto__";
  const specialRecipe = recipe({
    variants: {
      [specialAxis]: {
        active: {
          color: "blue",
        },
      },
    },
  });
  const specialProps = Object.fromEntries([
    [specialAxis, "active"],
    ["constructor", "consumer"],
  ]) as Record<typeof specialAxis, "active"> & { readonly constructor: string };
  const specialSplit = splitRecipeProps(specialRecipe, specialProps);

  assert.equal(Object.hasOwn(specialSplit.variantProps, specialAxis), true);
  assert.equal(Reflect.get(specialSplit.variantProps, specialAxis), "active");
  assert.equal(Reflect.getPrototypeOf(specialSplit.variantProps), Object.prototype);
  assert.deepEqual(specialSplit.otherProps, { constructor: "consumer" });

  const field = slotRecipe({
    slots: ["root", "control"] as const,
    variants: {
      density: {
        compact: {
          control: {
            minHeight: 28,
          },
        },
        comfortable: {
          control: {
            minHeight: 36,
          },
        },
      },
    },
  });
  const splitFieldProps = splitSlotRecipeProps(field, {
    density: "compact",
    id: "email",
  });

  assert.deepEqual(splitFieldProps.variantProps, { density: "compact" });
  assert.deepEqual(splitFieldProps.otherProps, { id: "email" });
  assert.match(field(splitFieldProps.variantProps).control, /^dxs_/u);

  assert.throws(() => {
    splitRecipeProps(() => "", {});
  }, /splitRecipeProps\(\) requires a dx-styles recipe/u);
  assert.throws(() => {
    // @ts-expect-error Intentional runtime validation check.
    splitRecipeProps(button, null);
  }, /splitRecipeProps\(\) requires a props object/u);
  assert.throws(() => {
    splitSlotRecipeProps(() => ({}), {});
  }, /splitSlotRecipeProps\(\) requires a dx-styles slotRecipe/u);
}

async function testBuiltRootEntryStyleHandles() {
  const entryPath = join(process.cwd(), "dist/index.js");
  const moduleNamespace: unknown = await import(
    `${pathToFileURL(entryPath).href}?t=${Date.now()}-${Math.random()}`
  );

  assert.ok(isRootEntryModule(moduleNamespace));

  const externalHandle = moduleNamespace.createStyleHandle("public_button_root");

  assertSerializableStyleHandle(externalHandle, "public_button_root");

  const builtButton = moduleNamespace.recipe({
    variants: {
      size: {
        small: {
          minHeight: 28,
        },
      },
    },
  });
  const builtButtonProps = moduleNamespace.splitRecipeProps(builtButton, {
    id: "save",
    size: "small",
  });

  assert.deepEqual(builtButtonProps.variantProps, { size: "small" });
  assert.deepEqual(builtButtonProps.otherProps, { id: "save" });

  const builtField = moduleNamespace.slotRecipe({
    slots: ["root"] as const,
    variants: {
      density: {
        compact: {
          root: {
            minHeight: 28,
          },
        },
      },
    },
  });
  const builtFieldProps = moduleNamespace.splitSlotRecipeProps(builtField, {
    density: "compact",
    id: "email",
  });

  assert.deepEqual(builtFieldProps.variantProps, { density: "compact" });
  assert.deepEqual(builtFieldProps.otherProps, { id: "email" });
}

async function testBuiltPreevalRuntimeModule() {
  const entryPath = join(process.cwd(), "preeval-runtime.js");
  const moduleNamespace: unknown = await import(
    `${pathToFileURL(entryPath).href}?t=${Date.now()}-${Math.random()}`
  );

  assert.ok(isPreevalRuntimeModule(moduleNamespace));

  const style = Object.fromEntries([["__proto__", { color: "red" }]]);
  const preevalValue = moduleNamespace.preevalCss(style);

  assert.match(JSON.stringify(preevalValue), /"__proto__":\{"color":"red"\}/u);
}

function testPreevalRuntimeHelpers() {
  const { preevalCss, preevalRecipe } = loadPreevalRuntime();

  assert.throws(() => preevalCss("foo"), /previously declared css\(\) results/u);

  assert.throws(() => preevalCss(0), /style objects and previously declared css\(\) results/u);

  assert.throws(
    () => preevalCss(new Date()),
    /style objects and previously declared css\(\) results/u,
  );

  assert.throws(() => {
    return preevalCss(new String("foo"));
  }, /style objects and previously declared css\(\) results/u);

  assert.throws(() => {
    return preevalCss(new Number(1));
  }, /style objects and previously declared css\(\) results/u);

  assert.throws(
    () => preevalCss(new StyleInstance("red")),
    /style objects and previously declared css\(\) results/u,
  );

  assert.throws(
    () => preevalCss({ __dxStyles: { kind: "css" } }),
    /style objects and previously declared css\(\) results/u,
  );

  assert.throws(
    () => preevalCss({ __dxStyles: { kind: "css", style: undefined } }),
    /style objects and previously declared css\(\) results/u,
  );

  assert.throws(
    () => preevalCss({ ".[object Object] &": { color: "blue" } }),
    /class values cannot be interpolated into selector keys/u,
  );

  assert.throws(
    () => preevalCss({ "&:hover": preevalCss({ color: "red" }) }),
    /style property "&:hover" cannot embed a css\(\)\/recipe\(\)\/createTheme\(\) result/u,
  );

  assert.throws(
    () => preevalCss(preevalRecipe({ base: { color: "red" } })),
    /style objects and previously declared css\(\) results/u,
  );

  assert.match(JSON.stringify(preevalCss({ $rtl: true, paddingLeft: "4px" })), /\$rtl/u);

  assert.throws(
    () =>
      preevalCss({
        $noflip: false,
        color: "blue",
      }),
    /dx-styles \$noflip marker only accepts true\./u,
  );

  const crossRealmStyle = evaluateInNewContext('({ color: "blue" })');
  assert.ok(isRecord(crossRealmStyle));
  assert.deepEqual(preevalCss(crossRealmStyle), preevalCss({ color: "blue" }));
}

function testRuntimeSerializerPreservesSpecialDataProperties() {
  const astService = createTestAstService();
  const runtimeDefinition = {
    baseClassName: undefined,
    compoundVariants: [
      {
        className: "compound-class",
        matches: Object.fromEntries([["__proto__", "active"]]),
      },
    ],
    defaultVariants: Object.fromEntries([["__proto__", "active"]]),
    variantOrder: ["__proto__"],
    variants: Object.fromEntries([["__proto__", { active: "variant-class" }]]),
  };
  const runtimeDefinitionCode = expressionToCode(createValueNode(astService, runtimeDefinition));
  const decodedRuntimeDefinition = evaluateInNewContext(`(${runtimeDefinitionCode})`);

  assert.ok(isRuntimeRecipeDefinitionForTest(decodedRuntimeDefinition));

  const compoundVariant = expectPresent(
    decodedRuntimeDefinition.compoundVariants[0],
    "Expected serialized compound variant.",
  );

  assert.equal(Object.hasOwn(decodedRuntimeDefinition, "baseClassName"), true);
  assert.equal(Object.hasOwn(decodedRuntimeDefinition.defaultVariants, "__proto__"), true);
  assert.equal(Object.hasOwn(decodedRuntimeDefinition.variants, "__proto__"), true);
  assert.equal(Object.hasOwn(compoundVariant.matches, "__proto__"), true);
  assert.equal(createRuntimeRecipe(decodedRuntimeDefinition)(), "variant-class compound-class");

  const undefinedValueCode = expressionToCode(
    createValueNode(astService, { entries: [undefined], field: undefined }),
  );
  const decodedUndefinedValue = evaluateInNewContext(`(${undefinedValueCode})`);

  assert.ok(isRecord(decodedUndefinedValue));
  assert.equal(Object.hasOwn(decodedUndefinedValue, "field"), true);
  assert.equal(decodedUndefinedValue.field, undefined);
  assert.ok(Array.isArray(decodedUndefinedValue.entries));
  assert.equal(Object.hasOwn(decodedUndefinedValue.entries, "0"), true);
  assert.equal(decodedUndefinedValue.entries[0], undefined);
}

function testStyleObjectsPreserveSpecialDataProperties() {
  const { preevalCss } = loadPreevalRuntime();
  const style = Object.fromEntries([["__proto__", { color: "red" }]]);
  const preevalValue = preevalCss(style);

  assert.match(JSON.stringify(preevalValue), /"__proto__":\{"color":"red"\}/u);
  assert.equal(toCSSStyle(style), "__proto__{color:red;}");
}

function testProcessorRuntimeDefinitionsPreserveSpecialMatches() {
  const specialAxis = "__proto__";
  const runtimeDefinition = createRecipeRuntimeDefinition(
    "processor-special",
    {
      compoundVariants: [
        {
          [specialAxis]: "active",
          css: {
            fontWeight: 700,
          },
        },
      ],
      variants: {
        [specialAxis]: {
          active: {
            color: "blue",
          },
        },
      },
    },
    false,
  );
  const compoundVariant = expectPresent(
    runtimeDefinition.compoundVariants[0],
    "Expected processor compound variant.",
  );

  assert.equal(Object.hasOwn(compoundVariant.matches, specialAxis), true);
  assert.equal(readOwnStringProperty(compoundVariant.matches, specialAxis), "active");

  const booleanDefinition = createRecipeRuntimeDefinition(
    "processor-boolean",
    {
      compoundVariants: [{ checked: true, css: { fontWeight: 700 } }],
      defaultVariants: { checked: false },
      variants: {
        checked: {
          true: {
            color: "green",
          },
        },
      },
    },
    false,
  );

  assert.deepEqual(booleanDefinition.defaultVariants, { checked: "false" });
  assert.deepEqual(booleanDefinition.compoundVariants[0]?.matches, { checked: "true" });
}

function testRecipeRuntimeDefinitionKeepsReadableClassNames() {
  const definition = createRecipeRuntimeDefinition(
    "button_x1",
    {
      base: { color: "red" },
      compoundVariants: [{ appearance: "primary", css: { fontWeight: 700 } }],
      variants: {
        appearance: {
          primary: { color: "blue" },
          outline: { color: "teal" },
        },
        size: {
          sm: { padding: 4 },
        },
      },
    },
    false,
  );

  assert.equal(definition.baseClassName, "button_x1__base");
  assert.equal(definition.variants.appearance.primary, "button_x1__appearance-primary");
  assert.equal(definition.variants.appearance.outline, "button_x1__appearance-outline");
  assert.equal(definition.variants.size.sm, "button_x1__size-sm");
  assert.equal(
    expectPresent(definition.compoundVariants[0], "Expected compound variant.").className,
    "button_x1__compound-0",
  );
}

function testSlotRecipeRuntimeDefinitionKeepsReadableClassNames() {
  const definition = createSlotRecipeRuntimeDefinition(
    "field_x1",
    {
      slots: ["root", "label"],
      base: { root: { display: "grid" } },
      compoundVariants: [{ size: "md", css: { label: { fontWeight: 700 } } }],
      variants: {
        size: {
          md: {
            root: { gap: 8 },
            label: { color: "blue" },
          },
        },
      },
    },
    false,
  );
  const compoundVariant = expectPresent(
    definition.compoundVariants[0],
    "Expected slot compound variant.",
  );

  assert.equal(definition.baseClassNames.root, "field_x1__root");
  assert.equal(definition.baseClassNames.label, "");
  assert.equal(definition.variants.size.md.root, "field_x1__root-size-md");
  assert.equal(definition.variants.size.md.label, "field_x1__label-size-md");
  assert.equal(compoundVariant.classNames.label, "field_x1__label-compound-0");
  assert.equal(compoundVariant.classNames.root, "");
}

function testRecipeRuntimeDefinitionDisambiguatesReadableLabels() {
  const config = {
    base: { color: "red" },
    compoundVariants: [{ compound: "0", css: { fontWeight: 700 } }],
    variants: {
      compound: { "0": { color: "blue" } },
      a: { "b-c": { color: "teal" } },
      "a-b": { c: { color: "plum" } },
      base: { "%": { color: "gray" } },
    },
  } as const;
  const definition = createRecipeRuntimeDefinition("button_x1", config, false);

  // "compound-0" is claimed by both the compound variant and the variant tuple;
  // the deterministic tuple hash keeps the two class names distinct.
  const compoundClassName = expectPresent(
    definition.compoundVariants[0],
    "Expected compound variant.",
  ).className;
  const axisClassName = definition.variants.compound["0"];
  assert.notEqual(compoundClassName, axisClassName);
  [compoundClassName, axisClassName].forEach((className) => {
    assert.match(className, /^button_x1__compound-0-[0-9a-z]+$/u);
  });

  // Sanitized labels collapse {"a":{"b-c"}} and {"a-b":{"c"}} to "a-b-c"; the
  // hash fallback must keep them apart.
  assert.notEqual(definition.variants.a["b-c"], definition.variants["a-b"].c);
  [definition.variants.a["b-c"], definition.variants["a-b"].c].forEach((className) => {
    assert.match(className, /^button_x1__a-b-c-[0-9a-z]+$/u);
  });

  // "base" is reserved for the base class, and "%" sanitizes to an empty
  // segment, so the variant label collapses to "base" and must be hashed away
  // from `button_x1__base`.
  assert.equal(definition.baseClassName, "button_x1__base");
  assert.notEqual(definition.variants.base["%"], "button_x1__base");
  assert.match(definition.variants.base["%"], /^button_x1__base-[0-9a-z]+$/u);

  // All generated names stay selector-safe and unique.
  const allClassNames = [
    compoundClassName,
    ...Object.values(definition.variants).flatMap((values) => Object.values(values)),
  ];
  allClassNames.forEach((className) => {
    assert.match(className, /^[0-9A-Za-z_-]+$/u);
  });
  assert.equal(new Set(allClassNames).size, allClassNames.length);

  // Identical configs resolve to identical names on every build.
  assert.deepEqual(createRecipeRuntimeDefinition("button_x1", config, false), definition);
}

function testRecipeRuntimeDefinitionMinifiedClassNamesAreStable() {
  // Locked to the dx-styles@1.0.0 minified output: these exact class names
  // shipped to consumers and must stay byte-identical for identical configs.
  const definition = createRecipeRuntimeDefinition(
    "button_x1",
    {
      compoundVariants: [{ appearance: "primary", css: { fontWeight: 700 } }],
      variants: {
        appearance: { primary: { color: "blue" } },
        size: { sm: { padding: 4 } },
      },
    },
    true,
  );

  assert.equal(definition.variants.appearance.primary, "button_x1_7xs7ox");
  assert.equal(definition.variants.size.sm, "button_x1_mq2cwe");
  assert.equal(
    expectPresent(definition.compoundVariants[0], "Expected compound variant.").className,
    "button_x1_64otyw",
  );

  const slotDefinition = createSlotRecipeRuntimeDefinition(
    "field_x1",
    {
      slots: ["root", "label"],
      base: { root: { display: "grid" } },
      compoundVariants: [{ size: "md", css: { label: { fontWeight: 700 } } }],
      variants: {
        size: { md: { root: { gap: 8 } } },
      },
    },
    true,
  );

  assert.equal(slotDefinition.baseClassNames.root, "field_x1_g9pemf");
  assert.equal(slotDefinition.variants.size.md.root, "field_x1_fiwg79");
  assert.equal(
    expectPresent(slotDefinition.compoundVariants[0], "Expected slot compound variant.")
      .classNames.label,
    "field_x1_hv57xe",
  );
}

function testPackageExports() {
  const packageJsonValue: unknown = JSON.parse(
    readFileSync(join(process.cwd(), "package.json"), "utf8"),
  );

  assert.ok(isDxStylesPackageJson(packageJsonValue));

  const packageJson = packageJsonValue;
  const packageRoot = join(process.cwd(), ".");
  const exportPaths = Object.values(packageJson.exports)
    .flatMap((entry) => [entry.bun, entry.default, entry.import, entry.require, entry.types])
    .filter((entry): entry is string => typeof entry === "string");
  const runtimeExport = packageJson.exports["./runtime"];
  const rootExport = packageJson.exports["."];
  const preevalRuntimeExport = packageJson.exports["./preeval-runtime"];

  assert.equal(rootExport.default, "./dist/index.js");
  assert.equal(rootExport.import, "./dist/index.js");
  assert.equal(rootExport["wyw-in-js"], undefined);
  assert.equal(runtimeExport.bun, "./dist/runtime/index.js");
  assert.equal(preevalRuntimeExport.import, "./preeval-runtime.js");
  assert.equal(preevalRuntimeExport.types, "./preeval-runtime.d.ts");
  assert.equal(packageJson.files.includes("dist/**/*.d.ts"), true);
  assert.equal(packageJson.files.includes("dist/**/*.js"), true);
  assert.equal(packageJson.files.includes("dist/**/*.js.map"), true);
  assert.equal(packageJson.files.includes("preeval-runtime.d.ts"), true);
  assert.equal(packageJson.files.includes("preeval-runtime.js"), true);
  assert.equal(packageJson.files.includes("processors/*.js"), true);
  assert.equal(packageJson.files.includes("wyw-eval-entry.js"), false);
  assert.equal(packageJson.files.includes("wyw-eval-entry.d.ts"), false);
  assert.equal(packageJson.files.includes("wyw-entry.js"), false);
  assert.equal(packageJson.files.includes("wyw-entry.d.ts"), false);
  assert.equal(packageJson.files.includes("wyw-runtime.js"), false);
  assert.equal(packageJson.files.includes("wyw-runtime.d.ts"), false);
  assert.equal(existsSync(join(packageRoot, "dist/style-handle-contract2.js")), false);

  [...exportPaths, ...Object.values(packageJson["wyw-in-js"].tags)].forEach((relativePath) => {
    assert.equal(
      existsSync(join(packageRoot, relativePath)),
      true,
      `Expected built artifact to exist: ${relativePath}`,
    );
  });

  const workspaceTsConfigValue: unknown = JSON.parse(
    readFileSync(join(process.cwd(), "tsconfig.base.json"), "utf8"),
  );

  assert.ok(isRecord(workspaceTsConfigValue));

  const workspaceTsConfig = workspaceTsConfigValue as WorkspaceTsConfig;
  assert.deepEqual(
    workspaceTsConfig.compilerOptions?.paths?.["dx-styles/preeval-runtime"],
    ["./preeval-runtime.ts"],
  );
}

async function testPackageExportConditionResolution() {
  const tempRootBase = join(process.cwd(), ".tmp", "dx-styles-build-tests");
  await mkdir(tempRootBase, { recursive: true });
  const packageRoot = await mkdtemp(join(tempRootBase, "package-conditions-"));

  try {
    await mkdir(join(packageRoot, "src"), { recursive: true });
    await writeFile(
      join(packageRoot, "package.json"),
      JSON.stringify(
        {
          name: "dx-styles-package-conditions-fixture",
          private: true,
          type: "module",
        },
        null,
        2,
      ),
    );
    await writeFile(join(packageRoot, "src", "index.ts"), "\n");
    await linkDxStylesFixtureDependency(packageRoot);

    const defaultResolved = resolvePackageExportWithNode(
      packageRoot,
      "dx-styles",
      ["import", "node", "default"],
    );
    const conditionResolved = resolvePackageExportWithNode(
      packageRoot,
      "dx-styles",
      ["wyw-in-js", "import", "node", "default"],
    );

    assert.equal(
      realpathSync(defaultResolved),
      realpathSync(resolve(process.cwd(), "dist/index.js")),
    );
    assert.equal(
      realpathSync(conditionResolved),
      realpathSync(resolve(process.cwd(), "dist/index.js")),
    );
  } finally {
    await rm(packageRoot, { force: true, recursive: true });
  }
}

async function testCssTransform() {
  const result = await runWywTransform(
    `
      import { css } from "dx-styles";

      const base = css({
        display: "flex",
        color: "red",
        "&:hover": {
          color: "green",
        },
        "@media (width >= 48rem)": {
          color: "purple",
        },
      });

      export const button = css(base, {
        color: "blue",
        fillOpacity: 0.5,
        gridRowSpan: 2,
        strokeWidth: 2,
        "&:hover": {
          color: "orange",
        },
        "@media (width >= 48rem)": {
          color: "black",
        },
      });
    `,
    "composition.ts",
  );

  assert.match(result.code, /export const button = "[^"]+"/u);
  assert.match(result.cssText ?? "", /\.button_[^{]+\{[^}]*display:flex;[^}]*color:blue;/u);
  assert.match(result.cssText ?? "", /color:blue;/u);
  assert.match(result.cssText ?? "", /fill-opacity:0.5;/u);
  assert.match(result.cssText ?? "", /grid-row-span:2;/u);
  assert.match(result.cssText ?? "", /stroke-width:2;/u);
  assert.equal((result.cssText ?? "").includes("grid-row-span:2px"), false);
  assert.equal((result.cssText ?? "").includes("stroke-width:2px"), false);
  assert.match(result.cssText ?? "", /:hover\{color:orange;\}/u);
  assert.match(result.cssText ?? "", /@media \(width >= 48rem\)\{[^}]*color:black;/u);
}

async function testFallbackArraySerialization() {
  // Unit level: arrays expand to repeated declarations in authored order.
  assert.equal(toCSSStyle({ opacity: [0, "0%"] }), "opacity:0;opacity:0%;");
  assert.equal(toCSSStyle({ zIndex: [1, 2] }), "z-index:1;z-index:2;");
  // px formatting applies per item; unitless properties stay unitless.
  assert.equal(toCSSStyle({ width: [100, "50vw"] }), "width:100px;width:50vw;");
  // Empty arrays emit nothing.
  assert.equal(toCSSStyle({ opacity: [], color: "red" }), "color:red;");

  // Transform level: both css() rules and keyframes frames keep the fallbacks.
  const result = await runWywTransform(
    `
      import { css, keyframes } from "dx-styles";

      export const fade = keyframes({
        from: { opacity: [0, "0%"] },
        to: { opacity: [1, "100%"] },
      });

      export const layer = css({
        width: ["100px", "50vw"],
        animationName: fade,
      });
    `,
    "fallback-arrays.ts",
  );

  const cssText = result.cssText ?? "";
  assert.ok(cssText.includes("opacity:0;opacity:0%;"), cssText);
  assert.ok(cssText.includes("opacity:1;opacity:100%;"), cssText);
  assert.ok(cssText.includes("width:100px;width:50vw;"), cssText);
}

const LAYER_FIXTURE_SOURCE = `
  import { createTheme, createTokenContract, css, keyframes, recipe, slotRecipe } from "dx-styles";

  const contract = createTokenContract({ color: { accent: null } }, { prefix: "layer-fixture" });

  export const theme = createTheme(contract, { color: { accent: "#f00" } });

  export const spin = keyframes({ from: { opacity: 0 }, to: { opacity: 1 } });

  export const box = css({
    color: "red",
    animationName: spin,
    "&[data-hovered]": { color: "blue" },
    "@media (width >= 48rem)": { padding: 8 },
  });

  export const pulsing = css({
    animation: "pulse 1s linear infinite",
    "@keyframes pulse": { from: { opacity: 0.5 }, to: { opacity: 1 } },
  });

  export const button = recipe({
    base: { display: "flex", "&[data-disabled]": { cursor: "not-allowed" } },
    variants: { size: { sm: { padding: 4 }, lg: { padding: 8 } } },
    compoundVariants: [{ size: "lg", css: { fontWeight: 600 } }],
    defaultVariants: { size: "sm" },
  });

  export const field = slotRecipe({
    slots: ["root", "label"],
    base: { root: { display: "grid" }, label: { fontSize: 14 } },
    variants: { dense: { true: { root: { gap: 2 } }, false: { root: { gap: 8 } } } },
    defaultVariants: { dense: "false" },
  });
`;

function readCssRuleLines(cssText: string): string[] {
  return cssText.split("\n").filter((line) => line.trim().length > 0);
}

function assertEveryStyleRuleIsLayered(cssText: string, layer: string): void {
  const lines = readCssRuleLines(cssText);

  assert.ok(lines.length > 0, cssText);
  lines.forEach((line) => {
    if (/^@(?:-webkit-)?keyframes /u.test(line)) {
      return;
    }

    assert.ok(line.startsWith(`@layer ${layer}{`), `Expected a rule inside @layer ${layer}: ${line}`);
  });
}

async function testLayerOptionIsOffByDefault() {
  const result = await runWywTransform(LAYER_FIXTURE_SOURCE, "layer/default.ts");

  assert.equal((result.cssText ?? "").includes("@layer"), false, result.cssText);
}

async function testLayerOptionWrapsSemanticRules() {
  const result = await runWywTransform(LAYER_FIXTURE_SOURCE, "layer/semantic.ts", {
    layer: "dx",
  });
  const cssText = result.cssText ?? "";

  assertEveryStyleRuleIsLayered(cssText, "dx");
  // Themes, plain styles, state selectors, media queries, recipe variants and
  // compound variants, and slot recipe slots all land in the layer.
  assert.match(cssText, /^@layer dx\{\.theme_[^{]+\{--layer-fixture-color-accent:#f00;\}\}$/mu);
  assert.match(cssText, /^@layer dx\{\.box_[^{]+\{color:red;[^}]*animation-name:spin_[^;]+;\}/mu);
  assert.match(cssText, /^@layer dx\{.*\.box_[^{]+\[data-hovered\]\{color:blue;\}/mu);
  assert.match(cssText, /^@layer dx\{.*@media \(width >= 48rem\)\{\.box_[^{]+\{padding:8px;\}\}/mu);
  assert.match(cssText, /^@layer dx\{.*\.button_[^{]+__base\[data-disabled\]\{cursor:not-allowed;\}/mu);
  assert.match(cssText, /^@layer dx\{\.button_[^{]+__size-lg\{padding:8px;\}\}$/mu);
  assert.match(cssText, /^@layer dx\{\.button_[^{]+__compound-0\{font-weight:600;\}\}$/mu);
  assert.match(cssText, /^@layer dx\{\.field_[^{]+__root\{[^}]*display:grid;\}\}$/mu);
  // Keyframes inline in a style stay after the layer, where WyW scopes them
  // and the references to them by the class of the style.
  const pulsingClass = /export const pulsing = "([^"\s]+)";/u.exec(result.code)?.[1];
  assert.ok(pulsingClass, result.code);
  assert.match(
    cssText,
    new RegExp(
      `^@layer dx\\{\\.${pulsingClass}\\{[^}]*animation:pulse-${pulsingClass} 1s linear infinite;\\}\\}` +
        `(?:@-webkit-keyframes [^{]+\\{[^@]+)?@keyframes pulse-${pulsingClass}\\{from\\{opacity:0\\.5;\\}`,
      "mu",
    ),
  );
  // @keyframes take no part in the cascade of element styles, and their names
  // are unique per build, so keyframes() stays outside the layer.
  const keyframesLine = readCssRuleLines(cssText).find((line) => line.includes("@keyframes spin_"));
  assert.ok(keyframesLine, cssText);
  assert.equal(keyframesLine.includes("@layer"), false, keyframesLine);
  assert.match(keyframesLine, /@keyframes spin_[^{]+\{from\{opacity:0;\}to\{opacity:1;\}\}$/u);
}

async function testLayerOptionRejectsAtomicOutput() {
  // Atom class names are shared between builds, so a layered atom and the same
  // atom of an unlayered build would apply to one element at once.
  await assert.rejects(
    runWywTransform(LAYER_FIXTURE_SOURCE, "layer/atomic.ts", { layer: "dx", output: "atomic" }),
    /processors\.dxStyles\.layer is not available with output: "atomic"/u,
  );
}

function invalidLayerMessage(layer: unknown): string {
  return `processors.dxStyles.layer must be a CSS layer name such as "dx" or "dx.components", got ${JSON.stringify(layer)}.`;
}

async function testLayerOptionRejectsInvalidNames() {
  const source = `import { css } from "dx-styles";\nexport const plain = css({ color: "red" });`;

  const invalidLayers = [
    "",
    "dx styles",
    "dx{",
    "1dx",
    "dx..components",
    ".dx",
    "dx.inherit",
    "dx.revert-rule",
    "dx\\2e x",
  ];

  for (const [index, layer] of invalidLayers.entries()) {
    await assert.rejects(
      runWywTransform(source, `layer/invalid-${index}.ts`, { layer }),
      (error: unknown) => error instanceof Error && error.message.includes(invalidLayerMessage(layer)),
    );
  }

  // Files that emit no style rule check the option too.
  const sourcesWithoutStyleRules = {
    "create-token-contract": `import { createTokenContract } from "dx-styles";
      export const tokens = createTokenContract({ color: { accent: null } }, { prefix: "layer-check" });`,
    "create-var": `import { createVar } from "dx-styles";\nexport const size = createVar();`,
    keyframes: `import { keyframes } from "dx-styles";
      export const spin = keyframes({ from: { opacity: 0 }, to: { opacity: 1 } });`,
    "style-handle": `import { createStyleHandle, css } from "dx-styles";
      const root = createStyleHandle("public_button_root");
      export const composed = css(root);`,
  };

  for (const [name, fileSource] of Object.entries(sourcesWithoutStyleRules)) {
    await assert.rejects(
      runWywTransform(fileSource, `layer/invalid-${name}.ts`, { layer: "dx styles" }),
      (error: unknown) =>
        error instanceof Error && error.message.includes(invalidLayerMessage("dx styles")),
      name,
    );
  }
}

function testLayerOptionAcceptsCssIdentifiers() {
  ["dx", "dx.components", "--dx", "-dx", "_dx-2", "dx.στοιχεία", "dx.ñ"].forEach((layer) => {
    assert.equal(readCssLayer({ processors: { dxStyles: { layer } } }), layer);
  });
  assert.equal(readCssLayer({ processors: { dxStyles: {} } }), undefined);
  assert.equal(readCssLayer({}), undefined);
}

function testLayerOptionKeepsTopLevelKeyframesOutside() {
  const options = { processors: { dxStyles: { layer: "dx" } } };
  const wrap = (cssText: string): string => {
    const [, [rules]] = createCssArtifact(
      options,
      {},
      { ".c": { className: "c", cssText, displayName: "c", start: undefined } },
      "components",
    );
    return rules[".c"].cssText;
  };
  const frames = "@keyframes pulse{from{opacity:0;}}";

  assert.equal(wrap(`color:red;${frames}`), `@layer dx{color:red;}${frames}`);
  assert.equal(wrap(frames), frames);
  // Nested keyframes are not scoped by WyW, so they stay where they are.
  assert.equal(
    wrap(`@media (x){${frames}}`),
    `@layer dx{@media (x){${frames}}}`,
  );
  // Brackets, quotes and semicolons inside strings, url(), escapes and comments
  // do not end a statement.
  assert.equal(wrap(`content:"}";${frames}`), `@layer dx{content:"}";}${frames}`);
  assert.equal(wrap(`content:'\\'}';${frames}`), `@layer dx{content:'\\'}';}${frames}`);
  assert.equal(
    wrap(`background:url(data:image/png;base64,AA==);${frames}`),
    `@layer dx{background:url(data:image/png;base64,AA==);}${frames}`,
  );
  assert.equal(
    wrap(`& .a\\'b{color:red;}${frames}`),
    `@layer dx{& .a\\'b{color:red;}}${frames}`,
  );
  assert.equal(
    wrap(`&:hover /* it's { */{color:red;}${frames}`),
    `@layer dx{&:hover /* it's { */{color:red;}}${frames}`,
  );
  assert.equal(wrap(`color:red;/* } */${frames}`), `@layer dx{color:red;}/* } */${frames}`);
  // A comment may follow the at-keyword directly, and WyW scopes such keyframes too.
  const commentedFrames = "@keyframes/**/ pulse{from{opacity:0;}}";
  assert.equal(wrap(`color:red;${commentedFrames}`), `@layer dx{color:red;}${commentedFrames}`);
  // In an unquoted url(), "/*" is a part of the URL, not the start of a comment.
  assert.equal(
    wrap(`background:url(https://example.test/*/icon.svg);${frames}`),
    `@layer dx{background:url(https://example.test/*/icon.svg);}${frames}`,
  );
  assert.equal(
    wrap(`background:url( "a)/*b" );${frames}`),
    `@layer dx{background:url( "a)/*b" );}${frames}`,
  );
}

async function testCssTransformComposesPublicStyleHandles() {
  const handle = createStyleHandle("public_button_root");

  assert.equal(css(handle), "public_button_root");

  const result = await runWywTransform(
    `
      import { createStyleHandle, css } from "dx-styles";

      const root = createStyleHandle("public_button_root");

      export const wrapper = css(root, {
        color: "red",
      });

      export const nested = css(wrapper, {
        backgroundColor: "blue",
      });

      export const composedOnly = css(root);
    `,
    "public-style-handle.ts",
  );

  const wrapperMatch = /export const wrapper = "public_button_root (wrapper_[^"]+)";/u.exec(
    result.code,
  );
  const nestedMatch = /export const nested = "public_button_root (nested_[^"]+)";/u.exec(
    result.code,
  );

  assert.ok(wrapperMatch, result.code);
  assert.ok(nestedMatch, result.code);
  assert.notEqual(wrapperMatch[1], nestedMatch[1]);
  assert.match(result.code, /export const composedOnly = "public_button_root";/u);
  assert.match(result.cssText ?? "", /\.wrapper_[^{]+\{[^}]*color:red;/u);
  assert.match(result.cssText ?? "", /\.nested_[^{]+\{[^}]*color:red;[^}]*background-color:blue;/u);
  assert.equal((result.cssText ?? "").includes("public_button_root"), false);
  assert.equal((result.cssText ?? "").includes("composedOnly_"), false);
}

async function testCssTransformRejectsNestedStyleHandles() {
  await assert.rejects(
    () =>
      runWywTransform(
        `
          import { createStyleHandle, css } from "dx-styles";

          const root = createStyleHandle("public_button_root");

          export const invalid = css({
            color: root,
          });
        `,
        "public-style-handle-invalid-style-object.ts",
      ),
    /style property "color" cannot reference a style handle/u,
  );

  await assert.rejects(
    () =>
      runWywTransform(
        `
          import { createStyleHandle, css } from "dx-styles";

          const root = createStyleHandle("public_button_root");

          export const invalid = css({
            color: [root],
          });
        `,
        "public-style-handle-invalid-style-array.ts",
      ),
    /style property "color" cannot use non-primitive array values/u,
  );
}

async function testCssTransformRejectsClassValuesInSelectorKeys() {
  // Interpolating a css()/recipe() result into a selector key stringifies the
  // preeval descriptor to "[object Object]"; the build must fail instead of
  // emitting the garbage selector.
  await assert.rejects(
    () =>
      runWywTransform(
        `
          import { css } from "dx-styles";

          const parent = css({ color: "red" });

          export const child = css({
            [\`.\${parent} &\`]: {
              color: "blue",
            },
          });
        `,
        "css-class-value-in-selector-key.ts",
      ),
    /class values cannot be interpolated into selector keys/u,
  );

  await assert.rejects(
    () =>
      runWywTransform(
        `
          import { css, recipe } from "dx-styles";

          const button = recipe({ base: { color: "red" }, variants: {} });

          export const child = css({
            [\`\${button} &\`]: {
              color: "blue",
            },
          });
        `,
        "recipe-class-value-in-selector-key.ts",
      ),
    /class values cannot be interpolated into selector keys/u,
  );
}

async function testCssTransformRejectsEmbeddedDescriptorValues() {
  await assert.rejects(
    () =>
      runWywTransform(
        `
          import { css } from "dx-styles";

          const parent = css({ color: "red" });

          export const child = css({
            "&:hover": parent,
          });
        `,
        "css-descriptor-as-style-value.ts",
      ),
    /style property "&:hover" cannot embed a css\(\)\/recipe\(\)\/createTheme\(\) result/u,
  );

  await assert.rejects(
    () =>
      runWywTransform(
        `
          import { css, recipe } from "dx-styles";

          const button = recipe({ base: { color: "red" }, variants: {} });

          export const child = css(button, {
            color: "blue",
          });
        `,
        "recipe-as-css-part.ts",
      ),
    /style objects and previously declared css\(\) results/u,
  );
}

async function testCssRtlTransform() {
  const result = await runWywTransform(
    `
      import { css } from "dx-styles";

      export const root = css({
        $rtl: true,
        left: 0,
        marginRight: "8px",
        paddingLeft: "4px",
        textAlign: "left",
      });
    `,
    "rtl-css.ts",
  );

  const cssText = result.cssText ?? "";

  assert.match(cssText, /left:0;/u);
  assert.match(cssText, /margin-right:8px;/u);
  assert.match(cssText, /padding-left:4px;/u);
  assert.match(cssText, /text-align:left;/u);
  assert.match(cssText, /\.root_[\w-]+:dir\(rtl\)\{[^}]*left:auto;[^}]*right:0;/u);
  assert.match(cssText, /\.root_[\w-]+:dir\(rtl\)\{[^}]*margin-left:8px;[^}]*margin-right:0;/u);
  assert.match(cssText, /\.root_[\w-]+:dir\(rtl\)\{[^}]*padding-left:0;[^}]*padding-right:4px;/u);
  assert.match(cssText, /\.root_[\w-]+:dir\(rtl\)\{[^}]*text-align:right;/u);
  assert.equal(cssText.includes(":dir(rtl) ."), false);
  assert.equal(cssText.includes("$rtl"), false);
}

async function testCssRtlTransformPreservesNestedScopes() {
  const result = await runWywTransform(
    `
      import { css } from "dx-styles";

      export const root = css({
        $rtl: true,
        "&:hover": {
          paddingRight: "6px",
        },
        "@media (width >= 48rem)": {
          left: 1,
        },
      });
    `,
    "rtl-nested.ts",
  );

  const cssText = result.cssText ?? "";

  assert.match(
    cssText,
    /\.root_[\w-]+:hover:dir\(rtl\)\{[^}]*padding-left:6px;[^}]*padding-right:0;/u,
  );
  assert.match(
    cssText,
    /@media \(width >= 48rem\)\{[\s\S]*\.root_[\w-]+:dir\(rtl\)\{[^}]*left:auto;[^}]*right:1px;/u,
  );
}

async function testCssRtlTransformRespectsNoFlip() {
  const result = await runWywTransform(
    `
      import { css } from "dx-styles";

      export const root = css({
        $rtl: true,
        paddingLeft: "4px",
        "&::before": {
          $noflip: true,
          left: 0,
        },
      });
    `,
    "rtl-noflip.ts",
  );

  const cssText = result.cssText ?? "";

  assert.match(cssText, /\.root_[\w-]+:dir\(rtl\)\{[^}]*padding-right:4px;/u);
  assert.match(cssText, /\.root_[^{]+::before\{left:0;\}/u);
  assert.equal(/\.root_[\w-]+:dir\(rtl\)::before/u.test(cssText), false);
  assert.equal(cssText.includes("$noflip"), false);
}

async function testCssRtlTransformPreservesAuthoredRtlSelector() {
  const result = await runWywTransform(
    `
      import { css } from "dx-styles";

      export const root = css({
        $rtl: true,
        left: 0,
        ":dir(rtl) &": {
          paddingLeft: "2px",
          right: 10,
        },
      });
    `,
    "rtl-authored-selector.ts",
  );

  const cssText = result.cssText ?? "";

  assert.equal(cssText.includes(":dir(rtl) :dir(rtl)"), false);
  // The authored `:dir(rtl) &` keeps its selector, stays exempt from mirroring
  // and comes after the generated override on the element itself.
  const generated = /\.root_[\w-]+:dir\(rtl\)\{[^}]*left:auto;[^}]*right:0;/u.exec(cssText);
  const authored = /:dir\(rtl\) \.root_[\w-]+\{[^}]*padding-left:2px;[^}]*right:10px;/u.exec(cssText);
  assert.ok(generated !== null);
  assert.ok(authored !== null);
  assert.ok(generated.index < authored.index);
  assert.equal(cssText.includes("left:10px"), false);
}

async function testCssRtlTransformLeavesPlainStylesUnchanged() {
  const result = await runWywTransform(
    `
      import { css } from "dx-styles";

      export const root = css({
        paddingLeft: "4px",
      });
    `,
    "rtl-plain.ts",
  );

  const cssText = result.cssText ?? "";

  assert.match(cssText, /padding-left:4px;/u);
  assert.equal(cssText.includes(":dir(rtl)"), false);
}

async function testCssRtlTransformRejectsInvalidMarkers() {
  await assert.rejects(
    () =>
      runWywTransform(
        `
          import { css } from "dx-styles";

          export const root = css({
            $rtl: false,
            color: "blue",
          });
        `,
        "rtl-invalid-marker.ts",
      ),
    /dx-styles \$rtl marker only accepts true\./u,
  );

  await assert.rejects(
    () =>
      runWywTransform(
        `
          import { css } from "dx-styles";

          export const root = css({
            color: true,
          });
        `,
        "rtl-invalid-boolean.ts",
      ),
    /dx-styles style property "color" cannot be true/u,
  );
}

async function testCssTransformRejectsUnsupportedScalars() {
  await assert.rejects(
    () =>
      runWywTransform(
        `
          import { css } from "dx-styles";

          export const button = css({
            width: NaN,
          });
        `,
        "css-invalid-non-finite-number.ts",
      ),
    /style property "width" must be a finite number/u,
  );

  await assert.rejects(
    () =>
      runWywTransform(
        `
          import { css } from "dx-styles";

          export const button = css(0);
        `,
        "css-invalid-scalar.ts",
      ),
    /style objects and previously declared css\(\) results/u,
  );

  await assert.rejects(
    () =>
      runWywTransform(
        `
          import { css } from "dx-styles";

          export const button = css(new Date());
        `,
        "css-invalid-instance.ts",
      ),
    /style objects and previously declared css\(\) results|unsupported non-plain object \(Date\)/u,
  );

  await assert.rejects(
    () =>
      runWywTransform(
        `
          import { css } from "dx-styles";

          const malformed = { __dxStyles: { kind: "css" } };

          export const button = css(malformed);
        `,
        "css-invalid-descriptor.ts",
      ),
    /style objects and previously declared css\(\) results/u,
  );
}

// Guards the static-vs-eval equivalence of css() composition shapes. This is
// also the acceptance harness for a future css() processor manifest: wyw's
// current `style-object-call` semantics collapse css() results to a class-name
// string, while the eval path sees a preeval descriptor (with registry side
// effects and the "[object Object]" selector-key diagnostic built on top), so
// the tag must stay on the JS implementation until wyw can express both value
// domains. Every case below must stay byte-identical across strategies.
async function testCssStaticParityMatrix() {
  const tempRootBase = join(process.cwd(), ".tmp", "dx-styles-static-css-tests");
  await mkdir(tempRootBase, { recursive: true });

  const cases: readonly {
    readonly entry: string;
    readonly expectStatic: boolean;
    readonly files?: Readonly<Record<string, string>>;
    readonly name: string;
  }[] = [
    {
      entry: [
        'import { css } from "dx-styles";',
        "",
        'export const a = css({ color: "red" });',
        "",
      ].join("\n"),
      expectStatic: true,
      name: "plain-object",
    },
    {
      entry: [
        'import { css } from "dx-styles";',
        "",
        'export const a = css({ color: "red" }, { padding: "4px" });',
        "",
      ].join("\n"),
      expectStatic: true,
      name: "merge-two-objects",
    },
    {
      entry: [
        'import { css } from "dx-styles";',
        "",
        'const tokens = { accent: "rebeccapurple", pad: "6px" };',
        "",
        "export const a = css({ color: tokens.accent, padding: tokens.pad });",
        "",
      ].join("\n"),
      expectStatic: true,
      name: "same-file-const-refs",
    },
    {
      entry: [
        'import { createStyleHandle, css } from "dx-styles";',
        "",
        'const root = createStyleHandle("public_matrix_root");',
        "",
        'export const a = css(root, { color: "blue" });',
        "",
      ].join("\n"),
      expectStatic: false,
      name: "runtime-handle-compose",
    },
    {
      entry: [
        'import { css } from "dx-styles";',
        "",
        'const base = css({ color: "red" });',
        "",
        'export const b = css(base, { padding: "2px" });',
        "",
      ].join("\n"),
      expectStatic: true,
      name: "same-file-css-compose",
    },
    {
      entry: [
        'import { css } from "dx-styles";',
        'import { base } from "./base";',
        "",
        'export const b = css(base, { padding: "2px" });',
        "",
      ].join("\n"),
      expectStatic: true,
      files: {
        "base.ts": [
          'import { css } from "dx-styles";',
          "",
          'export const base = css({ color: "red" });',
          "",
        ].join("\n"),
      },
      name: "cross-file-css-compose",
    },
    {
      entry: [
        'import { css } from "dx-styles";',
        'import { pad } from "./dyn";',
        "",
        "export const a = css({ padding: pad });",
        "",
      ].join("\n"),
      expectStatic: false,
      files: {
        // String(...) keeps the value deterministic while staying opaque to
        // the static resolver, so the case exercises the eval fallback.
        "dyn.ts": ['export const pad = String("3px");', ""].join("\n"),
      },
      name: "dynamic-arg",
    },
  ];

  for (const item of cases) {
    const fixtureRoot = await mkdtemp(join(tempRootBase, `${item.name}-`));
    try {
      await Promise.all(
        Object.entries(item.files ?? {}).map(([name, source]) =>
          writeFile(join(fixtureRoot, name), source),
        ),
      );

      let evalFileCount = 0;
      const eventEmitter = new EventEmitter(
        (labels, type) => {
          if (type === "start" && labels.method === "transform:evalFile") {
            evalFileCount += 1;
          }
        },
        () => 0,
        () => {},
      );

      const staticResult = await runWywTransform(
        item.entry,
        join(fixtureRoot, "entry.ts"),
        { eventEmitter },
      );
      const executeResult = await runWywTransform(
        item.entry,
        join(fixtureRoot, "entry.ts"),
        { evalStrategy: "execute" },
      );

      assert.equal(
        staticResult.cssText,
        executeResult.cssText,
        `cssText parity failed for "${item.name}"`,
      );
      assert.equal(
        staticResult.code,
        executeResult.code,
        `code parity failed for "${item.name}"`,
      );
      if (item.expectStatic) {
        assert.equal(
          evalFileCount,
          0,
          `expected "${item.name}" to transform without eval`,
        );
      }
    } finally {
      await rm(fixtureRoot, { force: true, recursive: true });
    }
  }
}

async function testCreateVarTransform() {
  const result = await runWywTransform(
    `
      import { createVar, css, setVar } from "dx-styles";

      const bg = createVar();

      export const surface = css(setVar(bg, "red"), { color: bg });
    `,
    "create-var.ts",
  );

  const cssText = result.cssText ?? "";
  const declaration = /(--[a-zA-Z0-9_-]+):red;/u.exec(cssText);
  assert.ok(declaration, `expected a hashed private var declaration, got: ${cssText}`);
  const name = declaration[1];
  // The reference resolves to the very same hashed name as the declaration.
  assert.ok(cssText.includes(`color:var(${name})`), `expected color:var(${name}), got: ${cssText}`);
  // It is a private hashed name, not a readable public token.
  assert.equal(name.startsWith("--dxds-"), false);
}

async function testCreateVarCrossFileStaticTransform() {
  const tempRootBase = join(process.cwd(), ".tmp", "dx-styles-static-var-tests");
  await mkdir(tempRootBase, { recursive: true });
  const fixtureRoot = await mkdtemp(join(tempRootBase, "cross-file-"));

  const entrySource = [
    'import { css } from "dx-styles";',
    'import { accent, surface } from "./vars";',
    "",
    "export const panel = css({",
    "  background: surface,",
    "  color: accent,",
    "});",
    "",
  ].join("\n");

  try {
    await writeFile(
      join(fixtureRoot, "vars.ts"),
      [
        'import { createVar } from "dx-styles";',
        "",
        "export const accent = createVar();",
        "export const surface = createVar();",
        "",
      ].join("\n"),
    );

    let evalFileCount = 0;
    const eventEmitter = new EventEmitter(
      (labels, type) => {
        if (type === "start" && labels.method === "transform:evalFile") {
          evalFileCount += 1;
        }
      },
      () => 0,
      () => {},
    );

    const staticResult = await runWywTransform(entrySource, join(fixtureRoot, "entry.ts"), {
      eventEmitter,
    });

    // Imported private vars resolve statically: nothing is executed at build time.
    assert.equal(evalFileCount, 0);
    const cssText = staticResult.cssText ?? "";
    const references = [...cssText.matchAll(/var\((--[a-zA-Z0-9_-]+)\)/gu)].map(
      (match) => match[1],
    );
    // Both vars land as distinct hashed private names.
    assert.equal(new Set(references).size, 2, cssText);
    references.forEach((name) => {
      assert.equal(name?.startsWith("--dxds-"), false);
    });
    // No live construction survives, and the inlined import stays a watched
    // dependency so edits to the vars module still invalidate consumers.
    assert.equal(/createVar\s*\(/u.test(staticResult.code), false, staticResult.code);
    assert.equal(staticResult.code.includes("./vars"), false, staticResult.code);
    assert.equal(
      (staticResult.dependencies ?? []).some((dependency) => dependency.endsWith("vars.ts")),
      true,
      JSON.stringify(staticResult.dependencies ?? []),
    );

    // Forcing the eval path produces byte-identical output.
    const executeResult = await runWywTransform(entrySource, join(fixtureRoot, "entry.ts"), {
      evalStrategy: "execute",
    });
    assert.equal(staticResult.cssText, executeResult.cssText);
    assert.equal(staticResult.code, executeResult.code);
  } finally {
    await rm(fixtureRoot, { force: true, recursive: true });
  }
}

async function testKeyframesTransform() {
  const result = await runWywTransform(
    `
      import { css, keyframes } from "dx-styles";

      export const spin = keyframes({
        from: { transform: "rotate(0deg)" },
        to: { transform: "rotate(360deg)" },
      });

      export const spinner = css({
        animation: \`\${spin} 1s linear infinite\`,
      });

      export const label = css({
        animationName: spin,
      });
    `,
    "keyframes-basic.ts",
  );

  const nameMatch = /export const spin = "(spin_[^"\s]+)";/u.exec(result.code);
  assert.ok(nameMatch, result.code);
  const name = nameMatch[1];
  const cssText = result.cssText ?? "";

  // The rule is emitted top-level under the same deterministic name.
  assert.ok(cssText.includes(`@keyframes ${name}{from{`), cssText);
  // References embed the very same name as plain values.
  assert.ok(cssText.includes(`animation:${name} 1s linear infinite`), cssText);
  assert.ok(cssText.includes(`animation-name:${name}`), cssText);
  // The name is never treated as a class.
  assert.equal(cssText.includes(`.${name}`), false, cssText);
  // Frame declarations serialize with their values, not just the frame shells.
  assert.ok(cssText.includes("transform:rotate(360deg)"), cssText);
}

async function testKeyframesTransformRejectsInvalidConfigs() {
  await assert.rejects(
    () =>
      runWywTransform(
        `
          import { keyframes } from "dx-styles";

          const palette = () => undefined;
          export const bad = keyframes({ from: { color: palette().brand } });
        `,
        "keyframes-value-throws.ts",
      ),
    /undefined \(reading 'brand'\)|palette\(\)\.brand/u,
  );

  await assert.rejects(
    () =>
      runWywTransform(
        `
          import { keyframes } from "dx-styles";

          export const bad = keyframes("spin");
        `,
        "keyframes-invalid-string.ts",
      ),
    /dx-styles keyframes\(\) requires a statically analyzable keyframes object\./u,
  );

  await assert.rejects(
    () =>
      runWywTransform(
        `
          import { keyframes } from "dx-styles";

          export const bad = keyframes(
            { from: { opacity: 0 } },
            { to: { opacity: 1 } },
          );
        `,
        "keyframes-invalid-arity.ts",
      ),
    /dx-styles keyframes\(\) takes exactly one keyframes object\./u,
  );

  await assert.rejects(
    () =>
      runWywTransform(
        `
          import { keyframes } from "dx-styles";

          export const bad = keyframes({
            from: { "&:hover": { color: "red" } },
          });
        `,
        "keyframes-invalid-nested.ts",
      ),
    /dx-styles keyframes\(\) frame "from" cannot contain nested selectors \("&:hover"\)\./u,
  );

  await assert.rejects(
    () =>
      runWywTransform(
        `
          import { keyframes } from "dx-styles";

          export const bad = keyframes({
            $rtl: { transform: "none" },
          });
        `,
        "keyframes-invalid-rtl.ts",
      ),
    /dx-styles keyframes\(\) does not support the \$rtl marker inside frames\./u,
  );

  await assert.rejects(
    () =>
      runWywTransform(
        `
          import { keyframes } from "dx-styles";

          export const bad = keyframes({
            from: { opacity: NaN },
          });
        `,
        "keyframes-invalid-non-finite.ts",
      ),
    /dx-styles keyframes\(\) frame "from" property "opacity" must use finite numbers\./u,
  );
}

async function testKeyframesUsageSurfaces() {
  const result = await runWywTransform(
    `
      import { createTokenContract, keyframes, recipe } from "dx-styles";

      const tokens = createTokenContract(
        { motion: { distance: null } },
        { prefix: "kf-usage" },
      );

      export const slide = keyframes({
        "0%": { insetInlineStart: 0, opacity: 0.4 },
        "100%": { insetInlineStart: tokens.motion.distance, opacity: 1 },
      });

      export const badge = recipe({
        base: { display: "inline-flex" },
        variants: {
          motion: {
            sliding: { animation: \`\${slide} 2s ease-in-out infinite\` },
          },
        },
      });
    `,
    "keyframes-usage.ts",
  );

  const cssText = result.cssText ?? "";
  const nameMatch = /@keyframes (slide_[^{\s]+)\{/u.exec(cssText);
  assert.ok(nameMatch, cssText);
  const name = nameMatch[1];

  // Token references land inside frames as var() values.
  assert.ok(cssText.includes("inset-inline-start:var(--kf-usage-motion-distance)"), cssText);
  // Percentage frame keys pass through verbatim; unitless numbers formatted as usual.
  assert.ok(cssText.includes("0%{inset-inline-start:0;opacity:0.4;}"), cssText);
  // The recipe variant rule references the same deterministic name.
  assert.ok(cssText.includes(`animation:${name} 2s ease-in-out infinite`), cssText);
  // Recipe-generated selectors carry a content hash between the display name and the
  // segment (see testRecipeTransformMinifiesClassNames), so pin the segment suffix
  // rather than a literal "badge__motion-sliding".
  assert.match(cssText, /\.badge_[^_{\s]+__motion-sliding\{/u);
}

async function testKeyframesCrossFileStaticTransform() {
  const tempRootBase = join(process.cwd(), ".tmp", "dx-styles-static-keyframes-tests");
  await mkdir(tempRootBase, { recursive: true });
  const fixtureRoot = await mkdtemp(join(tempRootBase, "cross-file-"));

  const motionSource = [
    'import { keyframes } from "dx-styles";',
    "",
    "export const spin = keyframes({",
    '  from: { transform: "rotate(0deg)" },',
    '  to: { transform: "rotate(360deg)" },',
    "});",
    "",
  ].join("\n");
  const entrySource = [
    'import { css } from "dx-styles";',
    'import { spin } from "./motion";',
    "",
    "export const spinner = css({",
    "  animationName: spin,",
    "});",
    "",
  ].join("\n");

  try {
    await writeFile(join(fixtureRoot, "motion.ts"), motionSource);

    let evalFileCount = 0;
    const eventEmitter = new EventEmitter(
      (labels, type) => {
        if (type === "start" && labels.method === "transform:evalFile") {
          evalFileCount += 1;
        }
      },
      () => 0,
      () => {},
    );

    const entryResult = await runWywTransform(entrySource, join(fixtureRoot, "entry.ts"), {
      eventEmitter,
    });
    const motionResult = await runWywTransform(motionSource, join(fixtureRoot, "motion.ts"));

    // The name embedded into the consumer matches the emitted @keyframes rule
    // from the declaring module's own transform — the determinism contract.
    const declaredName = /@keyframes (spin_[^{\s]+)\{/u.exec(motionResult.cssText ?? "")?.[1];
    assert.ok(declaredName, motionResult.cssText ?? "");
    assert.ok(
      (entryResult.cssText ?? "").includes(`animation-name:${declaredName}`),
      entryResult.cssText ?? "",
    );
    // The consumer itself emits no @keyframes rule.
    assert.equal((entryResult.cssText ?? "").includes("@keyframes"), false, entryResult.cssText);

    // Static resolution handles the imported name without executing modules.
    assert.equal(evalFileCount, 0);

    // The default (static) output keeps a bare side-effect import of the
    // declaring module — that import is load-bearing: it keeps motion.ts in
    // the bundler graph so its @keyframes rule ships with the app CSS.
    assert.ok(entryResult.code.includes('import "./motion";'), entryResult.code);

    // Forcing full evaluation inlines the name. The engine may still keep the
    // declaring module as a side-effect import; the emitted CSS and the
    // embedded animation name stay byte-identical across strategies.
    const executeResult = await runWywTransform(entrySource, join(fixtureRoot, "entry.ts"), {
      evalStrategy: "execute",
    });
    assert.equal(entryResult.cssText, executeResult.cssText);
    assert.ok(
      (executeResult.cssText ?? "").includes(`animation-name:${declaredName}`),
      executeResult.cssText ?? "",
    );
    assert.equal(executeResult.code.includes("import { spin }"), false, executeResult.code);
    assert.ok(executeResult.code.includes(`animation-name`) === false, executeResult.code);

    const embeddedName = (code: string) =>
      /export const spinner = "([^"]+)";/u.exec(code)?.[1];
    assert.equal(embeddedName(executeResult.code), embeddedName(entryResult.code));

    // Hybrid parity too.
    const hybridResult = await runWywTransform(entrySource, join(fixtureRoot, "entry.ts"), {
      evalStrategy: "hybrid",
    });
    assert.equal(entryResult.cssText, hybridResult.cssText);
    assert.equal(entryResult.code, hybridResult.code);
  } finally {
    await rm(fixtureRoot, { force: true, recursive: true });
  }
}

async function testCssInlineKeyframesScoping() {
  const result = await runWywTransform(
    `
      import { css } from "dx-styles";

      export const spinner = css({
        animation: "spin 1s linear infinite",
        "@keyframes spin": {
          from: { transform: "rotate(0deg)" },
          to: { transform: "rotate(360deg)" },
        },
      });

      export const dangling = css({
        animationName: "spin",
      });

      export const wave = css({
        animation: ":global(wave) 2s infinite",
        "@keyframes :global(wave)": {
          from: { transform: "rotate(0)" },
          to: { transform: "rotate(10deg)" },
        },
      });

      // The documented global pattern: :global() on the declaration key only,
      // plain name in the reference. A :global keyframes is not "scoped", so
      // the suffixer leaves the plain reference alone.
      export const pulse = css({
        animation: "pulse 3s ease-in-out",
        "@keyframes :global(pulse)": {
          from: { opacity: 0.4 },
          to: { opacity: 1 },
        },
      });
    `,
    "css-inline-keyframes.ts",
  );

  const cssText = result.cssText ?? "";
  const spinnerClass = /export const spinner = "([^"\s]+)";/u.exec(result.code)?.[1];
  assert.ok(spinnerClass, result.code);

  // Inline keyframes are scoped per rule: name suffixed with the rule's class,
  // same-rule animation shorthand rewritten (wyw's stylis keyframe suffixer).
  assert.ok(cssText.includes(`@keyframes spin-${spinnerClass}{`), cssText);
  assert.ok(cssText.includes(`animation:spin-${spinnerClass} 1s linear infinite`), cssText);

  // Documented limitation: a cross-rule reference stays unscoped and dangles.
  assert.ok(cssText.includes("animation-name:spin;"), cssText);
  assert.equal(cssText.includes("@keyframes spin{"), false, cssText);

  // :global() opts out of scoping for the @keyframes rule itself: it emits
  // under the raw name "wave" (no suffix, no ":global(" wrapper).
  assert.ok(cssText.includes("@keyframes wave{"), cssText);

  // The same-rule "animation" shorthand reference is unwrapped to the raw
  // global name and gets vendor prefixes like any other animation declaration.
  assert.ok(cssText.includes("animation:wave 2s infinite;"), cssText);
  assert.ok(cssText.includes("-webkit-animation:wave 2s infinite;"), cssText);
  assert.equal(cssText.includes(":global(wave)"), false, cssText);

  // The documented global pattern works end to end: the rule emits under the
  // raw name, and the plain-name reference stays untouched and gets vendor
  // prefixes like any other animation declaration.
  assert.ok(cssText.includes("@keyframes pulse{"), cssText);
  assert.ok(cssText.includes("animation:pulse 3s ease-in-out;"), cssText);
  assert.ok(cssText.includes("-webkit-animation:pulse 3s ease-in-out;"), cssText);
  assert.equal(cssText.includes(":global(pulse)"), false, cssText);
}

async function testCreateTokenContractTransform() {
  // Parity baseline: the runtime fallback names leaves purely from (shape, prefix).
  const runtimeContract = createTokenContract(
    {
      color: {
        accent: null,
      },
    },
    { prefix: "tc-transform" },
  );
  assert.equal(runtimeContract.color.accent, "var(--tc-transform-color-accent)");

  const result = await runWywTransform(
    `
      import { createTokenContract, css } from "dx-styles";

      const tokens = createTokenContract({
        color: {
          accent: null,
        },
      }, { prefix: "tc-transform" });

      export const accentVar = tokens.color.accent;

      export const surface = css({ color: tokens.color.accent });
    `,
    "create-token-contract.ts",
  );

  // The contract call is replaced with a plain object literal — not left as a live
  // createTokenContract()/preeval call that every consumer would re-run in eval.
  assert.equal(/createTokenContract\s*\(/u.test(result.code), false, result.code);
  assert.equal(result.code.includes("preevalCreateTokenContract"), false, result.code);
  assert.match(result.code, /var\(--tc-transform-color-accent\)/u);

  // The css() consumer resolved the contract leaf statically into the extracted rule,
  // proving the contract is consumable without dragging its construction into eval.
  assert.match(result.cssText ?? "", /color:var\(--tc-transform-color-accent\)/u);
}

async function testCreateTokenContractCrossFileStaticTransform() {
  const tempRootBase = join(process.cwd(), ".tmp", "dx-styles-static-contract-tests");
  await mkdir(tempRootBase, { recursive: true });
  const fixtureRoot = await mkdtemp(join(tempRootBase, "cross-file-"));

  const entrySource = [
    'import { createTheme, css } from "dx-styles";',
    'import { tokens } from "./tokens";',
    "",
    "export const surface = css({ color: tokens.color.accent });",
    "",
    "export const theme = createTheme(tokens, {",
    "  color: {",
    '    accent: "rebeccapurple",',
    "  },",
    '  spacing: "8px",',
    "});",
    "",
  ].join("\n");

  try {
    await writeFile(
      join(fixtureRoot, "tokens.ts"),
      [
        'import { createTokenContract } from "dx-styles";',
        "",
        "export const tokens = createTokenContract(",
        "  {",
        "    color: {",
        "      accent: null,",
        "    },",
        '    spacing: "gap",',
        "  },",
        '  { prefix: "tc-static" },',
        ");",
        "",
      ].join("\n"),
    );

    let evalFileCount = 0;
    const eventEmitter = new EventEmitter(
      (labels, type) => {
        if (type === "start" && labels.method === "transform:evalFile") {
          evalFileCount += 1;
        }
      },
      () => 0,
      () => {},
    );

    const staticResult = await runWywTransform(entrySource, join(fixtureRoot, "entry.ts"), {
      eventEmitter,
    });

    // The consumer resolves the imported contract statically: no module of the
    // graph is executed at build time.
    assert.equal(evalFileCount, 0);
    // css() reads a contract leaf as a plain var() reference.
    assert.match(staticResult.cssText ?? "", /color:var\(--tc-static-color-accent\)/u);
    // createTheme() receives the imported contract value and assigns both the
    // path-derived and the explicitly named leaves.
    assert.match(staticResult.cssText ?? "", /--tc-static-color-accent:rebeccapurple/u);
    assert.match(staticResult.cssText ?? "", /--tc-static-gap:8px/u);
    // No live construction or preeval shim survives in the emitted code.
    assert.equal(/createTokenContract\s*\(/u.test(staticResult.code), false, staticResult.code);
    assert.equal(staticResult.code.includes("preevalCreateTokenContract"), false, staticResult.code);
    // The static import is inlined away, but the contract module stays a watched
    // dependency so edits still invalidate consumers.
    assert.equal(staticResult.code.includes("./tokens"), false, staticResult.code);
    assert.equal(
      (staticResult.dependencies ?? []).some((dependency) => dependency.endsWith("tokens.ts")),
      true,
      JSON.stringify(staticResult.dependencies ?? []),
    );

    // Forcing the eval path produces byte-identical output: the static shortcut
    // changes cost, not semantics.
    const executeResult = await runWywTransform(entrySource, join(fixtureRoot, "entry.ts"), {
      evalStrategy: "execute",
    });
    assert.equal(staticResult.cssText, executeResult.cssText);
    assert.equal(staticResult.code, executeResult.code);
  } finally {
    await rm(fixtureRoot, { force: true, recursive: true });
  }
}

async function testRecipeTransform() {
  const result = await runWywTransform(
    `
      import { recipe } from "dx-styles";

      export const button = recipe({
        base: {
          color: "red",
        },
        variants: {
          checked: {
            true: {
              outlineWidth: 2,
            },
          },
          intent: {
            primary: {
              color: "blue",
            },
          },
        },
        compoundVariants: [
          {
            intent: "primary",
            css: {
              fontWeight: 700,
            },
          },
          {
            checked: true,
            css: {
              opacity: 0.8,
            },
          },
        ],
        defaultVariants: {
          checked: false,
          intent: "primary",
        },
      });
    `,
    "recipe.ts",
  );

  assert.match(result.code, /dx-styles\/runtime/u);
  assert.match(result.code, /createRuntimeRecipe/u);

  const cssText = result.cssText ?? "";
  const baseIndex = cssText.indexOf("color:red;");
  const variantIndex = cssText.indexOf("color:blue;");
  const compoundIndex = cssText.indexOf("font-weight:700;");

  assert.ok(baseIndex >= 0);
  assert.ok(variantIndex > baseIndex);
  assert.ok(compoundIndex > variantIndex);
  assert.match(cssText, /outline-width:2px;/u);
  assert.match(cssText, /opacity:0\.8;/u);
}

async function testRecipeTransformMinifiesClassNames() {
  const source = `
    import { recipe } from "dx-styles";

    export const button = recipe({
      base: {
        color: "red",
      },
      variants: {
        intent: {
          primary: {
            color: "blue",
          },
        },
      },
      compoundVariants: [
        {
          intent: "primary",
          css: {
            fontWeight: 700,
          },
        },
      ],
      defaultVariants: {
        intent: "primary",
      },
    });
  `;
  const fixtureName = "recipe-minified.ts";

  const dev = await runWywTransform(source, fixtureName);
  const prod = await runWywTransform(source, fixtureName, {
    displayName: false,
    minifyClassNames: true,
  });

  const devCss = dev.cssText ?? "";
  const prodCss = prod.cssText ?? "";

  // Dev keeps readable scoped suffixes; prod collapses them into short hashes.
  const devSelectors = extractCssSelectors(devCss);
  assert.ok(devSelectors.some((selector) => selector.endsWith("__base")));
  assert.ok(devSelectors.some((selector) => selector.endsWith("__intent-primary")));
  assert.ok(devSelectors.some((selector) => selector.endsWith("__compound-0")));
  assert.equal(prodCss.includes("intent-primary"), false);
  assert.equal(prodCss.includes("compound-0"), false);
  assert.ok(prodCss.length < devCss.length);

  const prodSelectors = extractCssSelectors(prodCss);
  assert.ok(prodSelectors.length >= 3);
  assert.equal(new Set(prodSelectors).size, prodSelectors.length);
  prodSelectors.forEach((selector) => {
    assert.ok(
      selector.length <= 32,
      `expected a short minified class name, got "${selector}" (${selector.length})`,
    );
    // The same name is baked into the runtime JS (CSS <-> runtime consistency).
    assert.ok(prod.code.includes(selector), `class "${selector}" missing from runtime code`);
  });

  // Deterministic across runs (stable caching).
  const prodAgain = await runWywTransform(source, fixtureName, {
    displayName: false,
    minifyClassNames: true,
  });
  assert.equal(prodAgain.cssText ?? "", prodCss);
  assert.equal(prodAgain.code, prod.code);
}

async function testRecipeTransformMinifyDisambiguatesSegments() {
  // Regression: a delimiter join would collapse ["variant","a","b c"] and
  // ["variant","a b","c"] to the same string and thus the same hashed class name.
  // stableStringify keeps the segment tuples distinct, so the two variants must
  // produce two different class names.
  const result = await runWywTransform(
    `
      import { recipe } from "dx-styles";

      export const button = recipe({
        variants: {
          "a": {
            "b c": {
              color: "red",
            },
          },
          "a b": {
            c: {
              color: "blue",
            },
          },
        },
      });
    `,
    "recipe-minify-collision.ts",
    {
      displayName: false,
      minifyClassNames: true,
    },
  );

  const selectors = extractCssSelectors(result.cssText ?? "");
  assert.equal(selectors.length, 2);
  assert.equal(
    new Set(selectors).size,
    2,
    "minified variant class names must not collide across segment boundaries",
  );
}

async function testRecipeTransformDisambiguatesReadableSegments() {
  // Same regression as the minified variant above, for readable dev names:
  // ["a","b c"] and ["a b","c"] both sanitize to the "a-b-c" label, so the
  // deterministic hash fallback must keep the two class names apart.
  const result = await runWywTransform(
    `
      import { recipe } from "dx-styles";

      export const button = recipe({
        variants: {
          "a": {
            "b c": {
              color: "red",
            },
          },
          "a b": {
            c: {
              color: "blue",
            },
          },
        },
      });
    `,
    "recipe-readable-collision.ts",
  );

  const selectors = extractCssSelectors(result.cssText ?? "");
  assert.equal(selectors.length, 2);
  assert.equal(
    new Set(selectors).size,
    2,
    "readable variant class names must not collide across segment boundaries",
  );
  selectors.forEach((selector) => {
    assert.match(selector, /__a-b-c-[0-9a-z]+$/u);
  });
}

async function testRecipeRtlTransform() {
  const result = await runWywTransform(
    `
      import { recipe } from "dx-styles";

      export const button = recipe({
        base: {
          $rtl: true,
          paddingLeft: "4px",
        },
        variants: {
          align: {
            end: {
              $rtl: true,
              textAlign: "right",
            },
          },
        },
        compoundVariants: [
          {
            align: "end",
            css: {
              $rtl: true,
              right: 0,
            },
          },
        ],
      });
    `,
    "rtl-recipe.ts",
  );

  const cssText = result.cssText ?? "";

  assert.equal(cssText.match(/:dir\(rtl\)/gu)?.length, 3);
  assert.match(cssText, /\.[\w-]+:dir\(rtl\)\{[^}]*padding-right:4px;/u);
  assert.match(cssText, /\.[\w-]+:dir\(rtl\)\{[^}]*text-align:left;/u);
  assert.match(cssText, /\.[\w-]+:dir\(rtl\)\{[^}]*left:0;[^}]*right:auto;/u);
}

async function testRecipeTransformUsesSafeVariantSelectors() {
  const result = await runWywTransform(
    `
      import { recipe } from "dx-styles";

      export const button = recipe({
        variants: {
          "a_b": {
            c: {
              color: "blue",
            },
          },
          a: {
            "b_c": {
              color: "green",
            },
          },
          "mode value": {
            "sm/md": {
              color: "purple",
            },
          },
        },
      });
    `,
    "recipe-selectors.ts",
  );

  const selectors = Array.from(
    (result.cssText ?? "").matchAll(/\.([^{\s]+)\{color:(blue|green|purple);/gu),
    (match) => match[1],
  );

  assert.equal(selectors.length, 3);
  assert.equal(new Set(selectors).size, 3);
  assert.equal((result.cssText ?? "").includes("mode value"), false);
  assert.equal((result.cssText ?? "").includes("sm/md"), false);
}

async function testRecipeTransformRejectsMalformedCompoundVariants() {
  await assert.rejects(
    () =>
      runWywTransform(
        `
          import { recipe } from "dx-styles";

          export const button = recipe({
            base: 0,
            variants: {},
          });
        `,
        "recipe-invalid-base-scalar.ts",
      ),
    /style objects and previously declared css\(\) results/u,
  );

  await assert.rejects(
    () =>
      runWywTransform(
        `
          import { recipe } from "dx-styles";

          export const button = recipe({
            variants: {
              size: {
                sm: {
                  color: "blue",
                },
              },
            },
            compoundVariants: [
              {
                size: 123,
                css: {
                  color: "blue",
                },
              },
            ],
          });
        `,
        "recipe-invalid-compound-match.ts",
      ),
    /compound variant #0 (?:must include css and string or boolean match values|requires string or boolean match values)/u,
  );

  await assert.rejects(
    () =>
      runWywTransform(
        `
          import { recipe } from "dx-styles";

          export const button = recipe({
            compoundVariants: [
              {
                size: "md",
              },
            ],
          });
        `,
        "recipe-invalid-compound-css.ts",
      ),
    /compound variant #0 (?:must include css and string or boolean match values|requires a css field)/u,
  );

  await assert.rejects(
    () =>
      runWywTransform(
        `
          import { recipe } from "dx-styles";

          export const button = recipe({
            variants: {
              size: {
                sm: {
                  color: "blue",
                },
              },
            },
            compoundVariants: [
              {
                siz: "sm",
                css: {
                  color: "blue",
                },
              },
            ],
          });
        `,
        "recipe-invalid-compound-axis.ts",
      ),
    /unknown variant axis "siz"/u,
  );
}

async function testSlotRecipeTransform() {
  const result = await runWywTransform(
    `
      import { slotRecipe } from "dx-styles";

      export const popover = slotRecipe({
        slots: ["root", "body"],
        base: {
          root: {
            display: "grid",
          },
          body: {
            padding: 12,
          },
        },
        variants: {
          checked: {
            false: {
              root: {
                opacity: 0.6,
              },
            },
            true: {
              root: {
                opacity: 1,
              },
            },
          },
          size: {
            md: {
              body: {
                gap: 8,
              },
            },
          },
        },
        defaultVariants: {
          checked: false,
          size: "md",
        },
      });
    `,
    "slot-recipe.ts",
  );

  assert.match(result.code, /createRuntimeSlotRecipe/u);
  assert.match(result.cssText ?? "", /display:grid;/u);
  assert.match(result.cssText ?? "", /padding:12px;/u);
  assert.match(result.cssText ?? "", /gap:8px;/u);
  assert.match(result.cssText ?? "", /opacity:0\.6;/u);
  assert.match(result.cssText ?? "", /opacity:1;/u);
}

async function testSlotRecipeTransformMinifiesClassNames() {
  const source = `
    import { slotRecipe } from "dx-styles";

    export const popover = slotRecipe({
      slots: ["root", "body"],
      base: {
        root: {
          display: "grid",
        },
        body: {
          padding: 12,
        },
      },
      variants: {
        size: {
          md: {
            body: {
              gap: 8,
            },
          },
        },
      },
      compoundVariants: [
        {
          size: "md",
          css: {
            root: {
              outlineWidth: 1,
            },
          },
        },
      ],
      defaultVariants: {
        size: "md",
      },
    });
  `;
  const fixtureName = "slot-recipe-minified.ts";

  const dev = await runWywTransform(source, fixtureName);
  const prod = await runWywTransform(source, fixtureName, {
    displayName: false,
    minifyClassNames: true,
  });

  const devCss = dev.cssText ?? "";
  const prodCss = prod.cssText ?? "";

  // The slot-variant path is the longest readable suffix in dev; prod must
  // collapse it into one short hash.
  const devSelectors = extractCssSelectors(devCss);
  assert.ok(devSelectors.some((selector) => selector.endsWith("__root")));
  assert.ok(devSelectors.some((selector) => selector.endsWith("__body")));
  assert.ok(devSelectors.some((selector) => selector.endsWith("__body-size-md")));
  assert.ok(devSelectors.some((selector) => selector.endsWith("__root-compound-0")));
  assert.equal(prodCss.includes("size-md"), false);
  assert.equal(prodCss.includes("compound-0"), false);
  assert.ok(prodCss.length < devCss.length);

  const prodSelectors = extractCssSelectors(prodCss);
  assert.ok(prodSelectors.length >= 4);
  assert.equal(new Set(prodSelectors).size, prodSelectors.length);
  prodSelectors.forEach((selector) => {
    assert.ok(
      selector.length <= 32,
      `expected a short minified class name, got "${selector}" (${selector.length})`,
    );
    assert.ok(prod.code.includes(selector), `class "${selector}" missing from runtime code`);
  });

  const prodAgain = await runWywTransform(source, fixtureName, {
    displayName: false,
    minifyClassNames: true,
  });
  assert.equal(prodAgain.cssText ?? "", prodCss);
  assert.equal(prodAgain.code, prod.code);
}

async function testSlotRecipeRtlTransform() {
  const result = await runWywTransform(
    `
      import { slotRecipe } from "dx-styles";

      export const popover = slotRecipe({
        slots: ["root", "arrow"],
        base: {
          root: {
            $rtl: true,
            marginLeft: "4px",
          },
        },
        variants: {
          placement: {
            end: {
              arrow: {
                $rtl: true,
                right: 0,
              },
            },
          },
        },
        compoundVariants: [
          {
            placement: "end",
            css: {
              root: {
                $rtl: true,
                textAlign: "left",
              },
            },
          },
        ],
      });
    `,
    "rtl-slot-recipe.ts",
  );

  const cssText = result.cssText ?? "";

  assert.equal(cssText.match(/:dir\(rtl\)/gu)?.length, 3);
  assert.match(cssText, /\.[\w-]+:dir\(rtl\)\{[^}]*margin-right:4px;/u);
  assert.match(cssText, /\.[\w-]+:dir\(rtl\)\{[^}]*left:0;[^}]*right:auto;/u);
  assert.match(cssText, /\.[\w-]+:dir\(rtl\)\{[^}]*text-align:right;/u);
}

async function testSlotRecipeTransformUsesSafeSlotSelectors() {
  const result = await runWywTransform(
    `
      import { slotRecipe } from "dx-styles";

      export const popover = slotRecipe({
        slots: ["root", "body content"],
        base: {
          "body content": {
            padding: 4,
          },
        },
        variants: {
          "a_b": {
            c: {
              "body content": {
                color: "blue",
              },
            },
          },
          a: {
            "b_c": {
              "body content": {
                color: "green",
              },
            },
          },
          "mode:value": {
            "sm/md": {
              "body content": {
                color: "purple",
              },
            },
          },
        },
      });
    `,
    "slot-recipe-selectors.ts",
  );

  const selectors = Array.from(
    (result.cssText ?? "").matchAll(/\.([^{\s]+)\{(?:padding:4px;|color:(?:blue|green|purple);)/gu),
    (match) => match[1],
  );

  assert.ok(selectors.length >= 4);
  assert.equal(new Set(selectors).size, selectors.length);
  assert.equal((result.cssText ?? "").includes("body content"), false);
  assert.equal((result.cssText ?? "").includes("sm/md"), false);
  assert.equal((result.cssText ?? "").includes("mode:value"), false);
}

async function testSlotRecipeTransformRejectsMalformedCompoundVariants() {
  await assert.rejects(
    () =>
      runWywTransform(
        `
          import { slotRecipe } from "dx-styles";

          export const popover = slotRecipe({
            slots: ["root"],
            compoundVariants: [
              {
                size: 123,
                css: {
                  root: {
                    color: "blue",
                  },
                },
              },
            ],
          });
        `,
        "slot-recipe-invalid-compound.ts",
      ),
    /compound variant #0 (?:must include css and string or boolean match values|requires string or boolean match values)/u,
  );

  await assert.rejects(
    () =>
      runWywTransform(
        `
          import { slotRecipe } from "dx-styles";

          export const popover = slotRecipe({
            slots: ["root"],
            variants: {
              size: {
                sm: {
                  root: {
                    color: "blue",
                  },
                },
              },
            },
            compoundVariants: [
              {
                size: "sm",
                css: 123,
              },
            ],
          });
        `,
        "slot-recipe-invalid-compound-css.ts",
      ),
    /compound variant #0 css must be a slot style object/u,
  );

  await assert.rejects(
    () =>
      runWywTransform(
        `
          import { slotRecipe } from "dx-styles";

          export const popover = slotRecipe({
            slots: ["root"],
            base: {
              root: 0,
            },
          });
        `,
        "slot-recipe-invalid-base-slot.ts",
      ),
    /style objects and previously declared css\(\) results/u,
  );

  await assert.rejects(
    () =>
      runWywTransform(
        `
          import { slotRecipe } from "dx-styles";

          export const popover = slotRecipe({
            slots: ["root"],
            base: {
              root: new Date(),
            },
          });
        `,
        "slot-recipe-invalid-base-instance.ts",
      ),
    /style objects and previously declared css\(\) results|unsupported non-plain object \(Date\)/u,
  );

  await assert.rejects(
    () =>
      runWywTransform(
        `
          import { slotRecipe } from "dx-styles";

          export const popover = slotRecipe({
            slots: ["root"],
            base: {
              body: {
                color: "blue",
              },
            },
          });
        `,
        "slot-recipe-unknown-base-slot.ts",
      ),
    /slotRecipe\(\) base references unknown slot "body"/u,
  );

  await assert.rejects(
    () =>
      runWywTransform(
        `
          import { slotRecipe } from "dx-styles";

          export const popover = slotRecipe({
            slots: ["root"],
            variants: {
              size: {
                md: {
                  body: {
                    color: "blue",
                  },
                },
              },
            },
          });
        `,
        "slot-recipe-unknown-variant-slot.ts",
      ),
    /slotRecipe\(\) variant "size\.md" references unknown slot "body"/u,
  );

  await assert.rejects(
    () =>
      runWywTransform(
        `
          import { slotRecipe } from "dx-styles";

          export const popover = slotRecipe({
            slots: ["root"],
            variants: {
              size: {
                md: {
                  root: {
                    color: "blue",
                  },
                },
              },
            },
            compoundVariants: [
              {
                size: "md",
                css: {
                  body: {
                    color: "blue",
                  },
                },
              },
            ],
          });
        `,
        "slot-recipe-unknown-compound-slot.ts",
      ),
    /slotRecipe\(\) compound variant #0 css references unknown slot "body"/u,
  );
}

async function testThemeTransform() {
  const runtimeContract = createTokenContract(
    {
      color: {
        accent: null,
      },
    },
    { prefix: "theme-transform" },
  );
  const runtimeAssignments = assignVars(runtimeContract, {
    color: {
      accent: "#f00",
    },
  });

  const result = await runWywTransform(
    `
      import { createTheme, createTokenContract } from "dx-styles";

      const contract = createTokenContract({
        color: {
          accent: null,
        },
      }, { prefix: "theme-transform" });

      export const themeClassName = createTheme(contract, {
        color: {
          accent: "#f00",
        },
      });
    `,
    "theme.ts",
  );

  assert.match(result.code, /export const themeClassName = "[^"]+"/u);
  assert.match(result.cssText ?? "", /#f00/u);

  const emittedVariableName = /(--[^:]+):#f00/u.exec(result.cssText ?? "")?.[1];
  const runtimeVariableNames = Object.keys(runtimeAssignments);

  assert.equal(runtimeVariableNames.length, 1);
  assert.equal(emittedVariableName, runtimeVariableNames[0]);
}

async function testThemeTransformRejectsPartialContract() {
  await assert.rejects(
    () =>
      runWywTransform(
        `
          import { createTheme, createTokenContract } from "dx-styles";

          const contract = createTokenContract({
            color: {
              accent: null,
              muted: null,
            },
          }, { prefix: "theme-invalid" });

          export const themeClassName = createTheme(contract, {
            color: {
              accent: "#f00",
            },
          });
        `,
        "theme-invalid.js",
      ),
    /Missing value for "color\.muted"\./u,
  );
}

async function testThemeTransformRejectsInvalidRootValues() {
  await assert.rejects(
    () =>
      runWywTransform(
        `
          import { createTheme, createTokenContract } from "dx-styles";

          const contract = createTokenContract({
            color: {
              accent: null,
            },
          }, { prefix: "theme-invalid-root" });

          export const themeClassName = createTheme(contract, "oops");
        `,
        "theme-invalid-root.js",
      ),
    /theme values must be an object\./u,
  );
}

async function testExplainMetadataTransform() {
  const result = await runWywTransform(
    `
      import { css, createTheme, createTokenContract, keyframes, recipe, slotRecipe } from "dx-styles";

      const shared = css({
        color: "red",
      });

      export const wobble = keyframes({
        from: { transform: "rotate(-3deg)", visibility: undefined },
        to: { transform: "rotate(3deg)", transitionDuration: ["120ms", "0.12s"] },
      });

      export const button = css(shared, {
        backgroundColor: "blue",
      });

      export const buttonRecipe = recipe({
        base: shared,
        variants: {
          size: {
            sm: shared,
          },
        },
        compoundVariants: [
          {
            size: "sm",
            css: shared,
          },
        ],
      });

      export const popoverRecipe = slotRecipe({
        slots: ["root", "body"],
        base: {
          root: shared,
        },
        variants: {
          size: {
            sm: {
              body: shared,
            },
          },
        },
        compoundVariants: [
          {
            size: "sm",
            css: {
              root: shared,
            },
          },
        ],
      });

      const contract = createTokenContract(
        {
          color: {
            accent: null,
          },
        },
        { prefix: "explain-metadata" },
      );

      export const themeClassName = createTheme(contract, {
        color: {
          accent: "#f00",
        },
      });
    `,
    "explain-metadata.ts",
    { outputMetadata: true },
  );

  const { metadata } = result;
  if (metadata == null) {
    assert.equal(
      supportsWywOutputMetadata(),
      false,
      "linked WyW transform should emit metadata when outputMetadata is enabled",
    );
    return;
  }

  const processorsByName = new Map(
    metadata.processors.map((processor) => [processor.displayName, processor] as const),
  );

  const sharedProcessor = expectPresent(
    processorsByName.get("shared"),
    "shared processor metadata is missing",
  );
  const buttonProcessor = expectPresent(
    processorsByName.get("button"),
    "button processor metadata is missing",
  );
  const buttonRecipeProcessor = expectPresent(
    processorsByName.get("buttonRecipe"),
    "buttonRecipe processor metadata is missing",
  );
  const popoverRecipeProcessor = expectPresent(
    processorsByName.get("popoverRecipe"),
    "popoverRecipe processor metadata is missing",
  );
  const themeProcessor = expectPresent(
    processorsByName.get("themeClassName"),
    "themeClassName processor metadata is missing",
  );
  const wobbleProcessor = expectPresent(
    processorsByName.get("wobble"),
    "wobble processor metadata is missing",
  );

  const sharedExplain = findDxStylesExplainPayload(sharedProcessor.artifacts);
  const buttonExplain = findDxStylesExplainPayload(buttonProcessor.artifacts);
  const buttonRecipeExplain = findDxStylesExplainPayload(buttonRecipeProcessor.artifacts);
  const popoverRecipeExplain = findDxStylesExplainPayload(popoverRecipeProcessor.artifacts);
  const themeExplain = findDxStylesExplainPayload(themeProcessor.artifacts);
  if (
    sharedExplain === null ||
    buttonExplain === null ||
    buttonRecipeExplain === null ||
    popoverRecipeExplain === null ||
    themeExplain === null
  ) {
    throw new Error("dx-styles explain metadata is missing");
  }

  assert.equal(sharedExplain.entries.length, 1);
  assert.equal(sharedExplain.entries[0].kind, "css");
  assert.equal(sharedExplain.entries[0].composeRefs.length, 0);
  assert.equal(typeof sharedExplain.entries[0].preevalClassName, "string");

  assert.deepEqual(buttonExplain.entries[0].composeRefs, [
    sharedExplain.entries[0].preevalClassName,
  ]);
  assert.equal(buttonExplain.entries[0].kind, "css");
  assert.equal(buttonExplain.entries[0].node, "style");

  assert.deepEqual(
    buttonRecipeExplain.entries.map((entry) => entry.node),
    ["base", "variant", "compound"],
  );
  const recipeVariantEntry = buttonRecipeExplain.entries[1];
  const recipeCompoundEntry = buttonRecipeExplain.entries[2];
  assert.equal(recipeVariantEntry.node, "variant");
  assert.equal(recipeCompoundEntry.node, "compound");
  assert.deepEqual(buttonRecipeExplain.entries[0].composeRefs, [
    sharedExplain.entries[0].preevalClassName,
  ]);
  assert.deepEqual(recipeVariantEntry.variant, { axis: "size", value: "sm" });
  assert.deepEqual(recipeVariantEntry.composeRefs, [sharedExplain.entries[0].preevalClassName]);
  assert.deepEqual(recipeCompoundEntry.matches, { size: "sm" });

  assert.deepEqual(
    popoverRecipeExplain.entries.map((entry) =>
      "slot" in entry ? { node: entry.node, slot: entry.slot } : { node: entry.node, slot: null },
    ),
    [
      { node: "base", slot: "root" },
      { node: "variant", slot: "body" },
      { node: "compound", slot: "root" },
    ],
  );
  const slotVariantEntry = popoverRecipeExplain.entries[1];
  const slotCompoundEntry = popoverRecipeExplain.entries[2];
  assert.equal(slotVariantEntry.node, "variant");
  assert.equal(slotCompoundEntry.node, "compound");
  assert.deepEqual(popoverRecipeExplain.entries[0].composeRefs, [
    sharedExplain.entries[0].preevalClassName,
  ]);
  assert.deepEqual(slotVariantEntry.variant, { axis: "size", value: "sm" });
  assert.deepEqual(slotCompoundEntry.matches, { size: "sm" });

  assert.equal(themeExplain.entries.length, 1);
  assert.equal(themeExplain.entries[0].kind, "theme");
  assert.equal(themeExplain.entries[0].node, "theme");
  assert.deepEqual(themeExplain.entries[0].variables, ["--explain-metadata-color-accent"]);
  assert.equal(typeof themeExplain.entries[0].preevalClassName, "string");

  const wobbleExplain = findDxStylesExplainPayload(wobbleProcessor.artifacts);
  if (wobbleExplain === null) {
    throw new Error("dx-styles keyframes explain metadata is missing");
  }

  assert.equal(wobbleExplain.entries.length, 1);
  const wobbleEntry = wobbleExplain.entries[0];
  if (wobbleEntry.kind !== "keyframes") {
    throw new Error(`expected keyframes explain entry, got "${wobbleEntry.kind}"`);
  }
  assert.equal(wobbleEntry.node, "keyframes");
  assert.deepEqual(wobbleEntry.frames, ["from", "to"]);
  assert.deepEqual(wobbleEntry.composeRefs, []);
  assert.match(wobbleEntry.preevalClassName, /^dxk_[0-9a-z]+$/u);

  // Twin-drift insurance: the processor's preevalClassName must equal the
  // runtime fallback's name for identical frames — including normalization
  // (the undefined value is dropped, the fallback array is preserved).
  assert.equal(
    wobbleEntry.preevalClassName,
    keyframes({
      from: { transform: "rotate(-3deg)", visibility: undefined },
      to: { transform: "rotate(3deg)", transitionDuration: ["120ms", "0.12s"] },
    }),
  );
  assert.equal(
    wobbleEntry.preevalClassName,
    keyframes({
      from: { transform: "rotate(-3deg)" },
      to: { transform: "rotate(3deg)", transitionDuration: ["120ms", "0.12s"] },
    }),
  );

  // WyW includes rule metadata in the production `.wyw-in-js.json` shape, so
  // selector/cssText records are available without recovering them from the
  // processors' "css" artifacts.
  const manifest = createDxStylesExplainManifest(metadata, {
    cssFile: "src/explain-metadata.wyw-in-js.css",
    source: "src/explain-metadata.ts",
  });
  assert.ok(Object.keys(manifest.rules).length > 0, JSON.stringify(manifest.rules));
  const explainIndex = createDxStylesExplainIndex(manifest);
  const buttonRecords = explainIndex.get(buttonExplain.entries[0].className);
  assert.ok(buttonRecords);
  assert.equal(buttonRecords.length, 1);
  assert.equal(buttonRecords[0].compose[0].className, sharedExplain.entries[0].className);
  assert.equal(buttonRecords[0].compose[0].symbol, "shared");
  assert.equal(buttonRecords[0].selector, `.${buttonExplain.entries[0].className}`);
  assert.equal(buttonRecords[0].cssText, "color:red;background-color:blue;");

  const wobbleRecords = explainIndex.get(wobbleEntry.className);
  assert.ok(wobbleRecords);
  assert.equal(wobbleRecords.length, 1);
  assert.equal(wobbleRecords[0].selector, `@keyframes ${wobbleEntry.className}`);
  assert.equal(
    wobbleRecords[0].cssText,
    "from{transform:rotate(-3deg);}to{transform:rotate(3deg);transition-duration:120ms;transition-duration:0.12s;}",
  );
}

function testExplainManifestFormatting() {
  const manifest: DxStylesExplainManifest = {
    cssFile: "src/button.wyw-in-js.css",
    dependencies: [],
    processors: [
      {
        artifacts: [
          [
            "dx-styles:explain",
            {
              entries: [
                {
                  className: "dxs_shared_out",
                  composeRefs: [],
                  kind: "css",
                  node: "style",
                  preevalClassName: "dxs_shared_ref",
                },
              ],
              version: 1,
            },
          ],
        ],
        className: "shared",
        displayName: "shared",
        start: { column: 2, line: 3 },
      },
      {
        artifacts: [
          [
            "dx-styles:explain",
            {
              entries: [
                {
                  className: "dxs_button_out",
                  composeRefs: ["dxs_shared_ref"],
                  kind: "css",
                  node: "style",
                  preevalClassName: "dxs_button_ref",
                },
              ],
              version: 1,
            },
          ],
        ],
        className: "button",
        displayName: "button",
        start: { column: 0, line: 8 },
      },
      {
        artifacts: [
          [
            "dx-styles:explain",
            {
              entries: [
                {
                  className: "dxr_button_size_sm",
                  composeRefs: ["dxs_shared_ref"],
                  kind: "recipe",
                  node: "variant",
                  variant: {
                    axis: "size",
                    value: "sm",
                  },
                },
              ],
              version: 1,
            },
          ],
        ],
        className: "buttonRecipe",
        displayName: "buttonRecipe",
        start: { column: 0, line: 12 },
      },
    ],
    replacements: [],
    rules: {
      ".dxr_button_size_sm": {
        className: "dxr_button_size_sm",
        cssText: "@media (width >= 768px){color:red;}",
        displayName: "buttonRecipe",
        start: { column: 0, line: 12 },
      },
      ".dxs_button_out": {
        className: "dxs_button_out",
        cssText: "&:hover{background:blue;}",
        displayName: "button",
        start: { column: 0, line: 8 },
      },
      ".dxs_shared_out": {
        className: "dxs_shared_out",
        cssText: "color:red;",
        displayName: "shared",
        start: { column: 2, line: 3 },
      },
    },
    source: "src/button.ts",
    version: 1,
  };

  const explainIndex = createDxStylesExplainIndex(manifest);
  const buttonRecords = explainIndex.get("dxs_button_out");
  const recipeRecords = explainIndex.get("dxr_button_size_sm");
  assert.ok(buttonRecords);
  assert.ok(recipeRecords);
  assert.equal(buttonRecords.length, 1);
  assert.equal(recipeRecords.length, 1);
  assert.deepEqual(buttonRecords[0].compose[0], {
    className: "dxs_shared_out",
    node: "style",
    reference: "dxs_shared_ref",
    source: "src/button.ts",
    symbol: "shared",
    unresolved: false,
  });
  assert.equal(recipeRecords[0].selector, ".dxr_button_size_sm");
  assert.equal(recipeRecords[0].cssText, "@media (width >= 768px){color:red;}");
  assert.equal(recipeRecords[0].node, "variant");
  assert.deepEqual(recipeRecords[0].variant, { axis: "size", value: "sm" });

  const report = formatDxStylesExplainReport(manifest, [
    "dxs_button_out",
    "dxr_button_size_sm missing",
  ]);
  assert.match(report, /dxs_button_out/u);
  assert.match(report, /compose: dxs_shared_out <= shared style \(src\/button\.ts\)/u);
  assert.match(report, /dxr_button_size_sm/u);
  assert.match(report, /variant: size=sm/u);
  assert.match(report, /css: @media \(width >= 768px\)\{color:red;\}/u);
  assert.match(report, /missing\n {2}status: not found/u);
}

function testKeyframesExplainFormatting() {
  const manifest = createDxStylesExplainManifest(
    {
      dependencies: [],
      processors: [
        {
          artifacts: [
            createExplainArtifact([
              {
                className: "wave_k1",
                composeRefs: [],
                frames: ["0%, 100%", "50%"],
                kind: "keyframes",
                node: "keyframes",
                preevalClassName: "dxk_test",
              },
            ]),
          ],
          className: "wave_k1",
          displayName: "wave",
          start: { column: 3, line: 7 },
        },
      ],
      replacements: [],
      rules: {
        "@keyframes wave_k1": {
          className: "wave_k1",
          cssText: "0%, 100%{transform:rotate(0);}50%{transform:rotate(10deg);}",
          displayName: "wave",
          start: { column: 3, line: 7 },
        },
      },
    },
    { cssFile: "src/wave.wyw-in-js.css", source: "src/wave.ts" },
  );

  const report = formatDxStylesExplainReport(manifest, ["wave_k1"]);

  assert.ok(report.includes("kind: keyframes"), report);
  assert.ok(report.includes("node: keyframes"), report);
  assert.ok(report.includes("frames: 0%, 100% | 50%"), report);
  assert.ok(report.includes("selector: @keyframes wave_k1"), report);
  assert.ok(report.includes("symbol: wave"), report);
}

function testExplainManifestHandlesAmbiguousComposeRefs() {
  const manifest: DxStylesExplainManifest = {
    cssFile: "src/button.wyw-in-js.css",
    dependencies: [],
    processors: [
      {
        artifacts: [
          [
            "dx-styles:explain",
            {
              entries: [
                {
                  className: "dxs_shared_primary",
                  composeRefs: [],
                  kind: "css",
                  node: "style",
                  preevalClassName: "dxs_shared_ref",
                },
              ],
              version: 1,
            },
          ],
        ],
        className: "sharedPrimary",
        displayName: "sharedPrimary",
        start: undefined,
      },
      {
        artifacts: [
          [
            "dx-styles:explain",
            {
              entries: [
                {
                  className: "dxs_shared_secondary",
                  composeRefs: [],
                  kind: "css",
                  node: "style",
                  preevalClassName: "dxs_shared_ref",
                },
              ],
              version: 1,
            },
          ],
        ],
        className: "sharedSecondary",
        displayName: "sharedSecondary",
        start: { column: 4, line: 7 },
      },
      {
        artifacts: [
          [
            "dx-styles:explain",
            {
              entries: [
                {
                  className: "dxs_button_out",
                  composeRefs: ["dxs_shared_ref"],
                  kind: "css",
                  node: "style",
                  preevalClassName: "dxs_button_ref",
                },
              ],
              version: 1,
            },
          ],
        ],
        className: "button",
        displayName: "button",
        start: { column: 0, line: 12 },
      },
    ],
    replacements: [],
    rules: {
      ".dxs_button_out": {
        className: "dxs_button_out",
        cssText: "background:blue;",
        displayName: "button",
        start: { column: 0, line: 12 },
      },
      ".dxs_shared_primary": {
        className: "dxs_shared_primary",
        cssText: "color:red;",
        displayName: "sharedPrimary",
        start: undefined,
      },
      ".dxs_shared_secondary": {
        className: "dxs_shared_secondary",
        cssText: "color:blue;",
        displayName: "sharedSecondary",
        start: { column: 4, line: 7 },
      },
    },
    source: "src/button.ts",
    version: 1,
  };

  const explainIndex = createDxStylesExplainIndex(manifest);
  const buttonRecords = explainIndex.get("dxs_button_out");
  assert.ok(buttonRecords);
  assert.equal(buttonRecords.length, 1);
  assert.deepEqual(buttonRecords[0].compose[0], {
    reason: "ambiguous",
    reference: "dxs_shared_ref",
    unresolved: true,
  });
  assert.equal(buttonRecords[0].start?.line, 12);

  const report = formatDxStylesExplainReport(manifest, ["dxs_button_out"]);
  assert.match(report, /compose: dxs_shared_ref \(ambiguous\)/u);
}

async function testDiagnosticsTransform() {
  const result = await runWywTransform(
    `
      import { css, recipe, slotRecipe } from "dx-styles";

      export const root = css({
        paddingLeft: "4px",
        float: "left",
        "&:hover": {
          textAlign: "right",
        },
      });

      export const button = recipe({
        base: {
          marginRight: "2px",
          float: "right",
        },
        variants: {
          align: {
            start: {
              textAlign: "left",
            },
          },
        },
      });

      export const popover = slotRecipe({
        slots: ["arrow"],
        base: {
          arrow: {
            right: 0,
          },
        },
      });
    `,
    "diagnostics.ts",
    { outputMetadata: true },
  );

  const diagnostics = readWywTestDiagnostics(result.diagnostics as unknown);

  assert.equal(diagnostics.length, 7);
  assert.deepEqual(
    diagnostics.map((diagnostic) => diagnostic.category),
    [
      "dx-styles/physical-direction-property",
      "dx-styles/physical-direction-value",
      "dx-styles/physical-direction-value",
      "dx-styles/physical-direction-property",
      "dx-styles/physical-direction-value",
      "dx-styles/physical-direction-value",
      "dx-styles/physical-direction-property",
    ],
  );
  assert.ok(
    diagnostics.every(
      (diagnostic) =>
        diagnostic.severity === "warning" &&
        diagnostic.filename.endsWith("diagnostics.ts") &&
        diagnostic.start !== null,
    ),
  );
  assert.match(diagnostics[0].message, /paddingInlineStart/u);
  assert.match(diagnostics[1].message, /float: "inline-start"/u);
  assert.match(diagnostics[2].message, /textAlign: "end"/u);
  assert.match(diagnostics[3].message, /marginInlineEnd/u);
  assert.match(diagnostics[4].message, /float: "inline-end"/u);
  assert.match(diagnostics[5].message, /textAlign: "start"/u);
  assert.match(diagnostics[6].message, /insetInlineEnd/u);

  const metadataArtifactNames =
    result.metadata?.processors.flatMap((processor) =>
      processor.artifacts.map(([artifactName]) => artifactName),
    ) ?? [];
  assert.equal(metadataArtifactNames.includes("wyw-in-js:diagnostic"), false);
}

async function testDiagnosticsDoNotRequireMetadataOutput() {
  const result = await runWywTransform(
    `
      import { css } from "dx-styles";

      export const root = css({
        paddingLeft: "4px",
      });
    `,
    "diagnostics-disabled.ts",
  );

  const diagnostics = readWywTestDiagnostics(result.diagnostics as unknown);

  assert.equal(diagnostics.length, 1);
  assert.equal(diagnostics[0].category, "dx-styles/physical-direction-property");
  assert.match(diagnostics[0].message, /paddingInlineStart/u);
}

async function testDiagnosticsRespectRtlMarkers() {
  const result = await runWywTransform(
    `
      import { css } from "dx-styles";

      export const root = css({
        $rtl: true,
        borderLeft: "1px solid red",
        left: 0,
        paddingLeft: "4px",
        textAlign: "left",
        "&::before": {
          $noflip: true,
          right: 0,
        },
      });
    `,
    "diagnostics-rtl.ts",
  );

  const diagnostics = readWywTestDiagnostics(result.diagnostics as unknown);

  assert.equal(diagnostics.length, 1);
  assert.equal(diagnostics[0].category, "dx-styles/physical-direction-property");
  assert.match(diagnostics[0].message, /borderInlineStart/u);
}

async function testSharedLibraryBuildExtractsDirectDxStylesImports() {
  const tempRootBase = join(process.cwd(), ".tmp", "dx-styles-build-tests");
  await mkdir(tempRootBase, { recursive: true });
  const packageRoot = await mkdtemp(join(tempRootBase, "build-direct-import-"));

  try {
    const srcRoot = join(packageRoot, "src");
    await mkdir(srcRoot, { recursive: true });
    await writeFile(
      join(packageRoot, "package.json"),
      JSON.stringify(
        {
          name: "dx-styles-build-direct-import-fixture",
          private: true,
          type: "module",
        },
        null,
        2,
      ),
    );
    await writeFile(
      join(srcRoot, "index.ts"),
      [
        'import { css } from "dx-styles";',
        "",
        'export const className = css({ color: "red" });',
        "",
      ].join("\n"),
    );
    await linkDxStylesFixtureDependency(packageRoot);

    runSharedLibraryBuild(packageRoot);

    const builtCode = await readFile(join(packageRoot, "dist/index.js"), "utf8");
    const builtCss = await readFile(join(packageRoot, "dist/index.css"), "utf8");
    const builtModule = await importBuiltModule(packageRoot, "index.js", isBuiltClassNameModule);

    assert.match(builtCode, /import\s*["']\.\/index\.css["'];/u);
    assert.equal(builtCode.includes("dx-styles"), false);
    assert.equal(typeof builtModule.className, "string");
    assert.ok(builtModule.className.length > 0);
    assert.equal(builtCode.includes('css({ color: "red" })'), false);
    assert.match(builtCss, /color:red;?/u);
  } finally {
    await rm(packageRoot, { force: true, recursive: true });
  }
}

async function testSharedLibraryBuildAllowsOrdinaryLocalClassExports() {
  const tempRootBase = join(process.cwd(), ".tmp", "dx-styles-build-tests");
  await mkdir(tempRootBase, { recursive: true });
  const packageRoot = await mkdtemp(join(tempRootBase, "build-ordinary-export-"));

  try {
    const srcRoot = join(packageRoot, "src");
    await mkdir(srcRoot, { recursive: true });
    await writeFile(
      join(packageRoot, "package.json"),
      JSON.stringify(
        {
          name: "dx-styles-build-ordinary-export-fixture",
          private: true,
          type: "module",
        },
        null,
        2,
      ),
    );
    await writeFile(
      join(srcRoot, "styles.ts"),
      [
        'import { css } from "dx-styles";',
        "",
        'export const base = css({ color: "red" });',
        "",
      ].join("\n"),
    );
    await writeFile(
      join(srcRoot, "index.ts"),
      ['import { base } from "./styles";', "", "export const className = base;", ""].join("\n"),
    );
    await linkDxStylesFixtureDependency(packageRoot);

    runSharedLibraryBuild(packageRoot);

    const builtCode = await readFile(join(packageRoot, "dist/index.js"), "utf8");
    const builtStylesCode = await readFile(join(packageRoot, "dist/styles.js"), "utf8");
    const builtStylesCss = await readFile(join(packageRoot, "dist/styles.css"), "utf8");
    const builtIndexModule = await importBuiltModule(
      packageRoot,
      "index.js",
      isBuiltClassNameModule,
    );
    const builtStylesModule = await importBuiltModule(packageRoot, "styles.js", isBuiltBaseModule);

    assert.match(builtCode, /from\s*['"]\.\/styles\.js['"]/u);
    assert.match(builtStylesCode, /import\s*["']\.\/styles\.css["'];/u);
    assert.equal(builtStylesCode.includes("dx-styles"), false);
    assert.equal(builtIndexModule.className, builtStylesModule.base);
    assert.equal(typeof builtStylesModule.base, "string");
    assert.ok(builtStylesModule.base.length > 0);
    assert.match(builtStylesCss, /color:red;?/u);
  } finally {
    await rm(packageRoot, { force: true, recursive: true });
  }
}

async function testSharedLibraryBuildSkipsNonTaggedDxStylesImports() {
  const tempRootBase = join(process.cwd(), ".tmp", "dx-styles-build-tests");
  await mkdir(tempRootBase, { recursive: true });
  const packageRoot = await mkdtemp(join(tempRootBase, "build-runtime-utility-"));

  try {
    const srcRoot = join(packageRoot, "src");
    await mkdir(srcRoot, { recursive: true });
    await writeFile(
      join(packageRoot, "package.json"),
      JSON.stringify(
        {
          name: "dx-styles-build-runtime-utility-fixture",
          private: true,
          type: "module",
        },
        null,
        2,
      ),
    );
    await writeFile(
      join(srcRoot, "utils.ts"),
      [
        'import { cx } from "dx-styles";',
        "",
        'export const className = cx("foo", "bar");',
        "",
      ].join("\n"),
    );
    await linkDxStylesFixtureDependency(packageRoot);

    runSharedLibraryBuild(packageRoot);

    const builtCode = await readFile(join(packageRoot, "dist/utils.js"), "utf8");
    const builtModule = await importBuiltModule(packageRoot, "utils.js", isBuiltClassNameModule);

    assert.match(builtCode, /dx-styles/u);
    assert.equal(builtCode.includes("./utils.css"), false);
    assert.equal(builtModule.className, cx("foo", "bar"));
    assert.equal(existsSync(join(packageRoot, "dist/utils.css")), false);
  } finally {
    await rm(packageRoot, { force: true, recursive: true });
  }
}

async function testSharedLibraryBuildSkipsAliasedRuntimeUtilityImports() {
  const tempRootBase = join(process.cwd(), ".tmp", "dx-styles-build-tests");
  await mkdir(tempRootBase, { recursive: true });
  const packageRoot = await mkdtemp(join(tempRootBase, "build-runtime-alias-"));

  try {
    const srcRoot = join(packageRoot, "src");
    await mkdir(srcRoot, { recursive: true });
    await writeFile(
      join(packageRoot, "package.json"),
      JSON.stringify(
        {
          name: "dx-styles-build-runtime-alias-fixture",
          private: true,
          type: "module",
        },
        null,
        2,
      ),
    );
    await writeFile(
      join(srcRoot, "utils.ts"),
      [
        'import { cx as css } from "dx-styles";',
        "",
        'export const className = css("foo", "bar");',
        "",
      ].join("\n"),
    );
    await linkDxStylesFixtureDependency(packageRoot);

    runSharedLibraryBuild(packageRoot);

    const builtCode = await readFile(join(packageRoot, "dist/utils.js"), "utf8");
    const builtModule = await importBuiltModule(packageRoot, "utils.js", isBuiltClassNameModule);

    assert.match(builtCode, /dx-styles/u);
    assert.equal(builtCode.includes("./utils.css"), false);
    assert.equal(builtModule.className, cx("foo", "bar"));
    assert.equal(existsSync(join(packageRoot, "dist/utils.css")), false);
  } finally {
    await rm(packageRoot, { force: true, recursive: true });
  }
}

async function testSharedLibraryBuildSkipsNonDxStylesTags() {
  const tempRootBase = join(process.cwd(), ".tmp", "dx-styles-build-tests");
  await mkdir(tempRootBase, { recursive: true });
  const packageRoot = await mkdtemp(join(tempRootBase, "build-non-dx-styles-"));

  try {
    const srcRoot = join(packageRoot, "src");
    await mkdir(srcRoot, { recursive: true });
    await writeFile(
      join(packageRoot, "package.json"),
      JSON.stringify(
        {
          name: "dx-styles-build-non-dx-styles-fixture",
          private: true,
          type: "module",
        },
        null,
        2,
      ),
    );
    await writeFile(
      join(srcRoot, "foreign-tag.ts"),
      [
        "export function defineForeignStyles<TValue>(value: TValue): TValue {",
        "  return value;",
        "}",
        "",
      ].join("\n"),
    );
    await writeFile(
      join(srcRoot, "index.ts"),
      [
        'import { defineForeignStyles } from "./foreign-tag";',
        "",
        'export const styles = defineForeignStyles({ root: { color: "red" } });',
        "",
      ].join("\n"),
    );

    runSharedLibraryBuild(packageRoot);

    const builtCode = await readFile(join(packageRoot, "dist/index.js"), "utf8");
    const builtHelperCode = await readFile(join(packageRoot, "dist/foreign-tag.js"), "utf8");
    assert.match(builtCode, /\.\/foreign-tag\.js/u);
    assert.match(builtCode, /defineForeignStyles/u);
    assert.match(builtHelperCode, /defineForeignStyles/u);
    assert.equal(builtCode.includes("./index.css"), false);
    assert.equal(existsSync(join(packageRoot, "dist/index.css")), false);
  } finally {
    await rm(packageRoot, { force: true, recursive: true });
  }
}

async function testSharedLibraryBuildRemovesCssArtifactsWhenDxStylesImportIsRemoved() {
  const tempRootBase = join(process.cwd(), ".tmp", "dx-styles-build-tests");
  await mkdir(tempRootBase, { recursive: true });
  const packageRoot = await mkdtemp(join(tempRootBase, "build-artifact-cleanup-"));

  try {
    const srcRoot = join(packageRoot, "src");
    const entryPath = join(srcRoot, "index.ts");

    await mkdir(srcRoot, { recursive: true });
    await writeFile(
      join(packageRoot, "package.json"),
      JSON.stringify(
        {
          name: "dx-styles-build-artifact-cleanup-fixture",
          private: true,
          type: "module",
        },
        null,
        2,
      ),
    );
    await writeFile(
      entryPath,
      [
        'import { css } from "dx-styles";',
        "",
        'export const className = css({ color: "red" });',
        "",
      ].join("\n"),
    );
    await linkDxStylesFixtureDependency(packageRoot);

    runSharedLibraryBuild(packageRoot);

    assert.equal(existsSync(join(packageRoot, "dist/index.css")), true);

    await writeFile(entryPath, ['export const className = "plain";', ""].join("\n"));

    runSharedLibraryBuild(packageRoot);

    const rebuiltCode = await readFile(join(packageRoot, "dist/index.js"), "utf8");
    const rebuiltModule = await importBuiltModule(packageRoot, "index.js", isBuiltClassNameModule);

    assert.equal(existsSync(join(packageRoot, "dist/index.css")), false);
    assert.equal(rebuiltCode.includes("./index.css"), false);
    assert.equal(rebuiltModule.className, "plain");
  } finally {
    await rm(packageRoot, { force: true, recursive: true });
  }
}

async function testSharedLibraryBuildRemovesArtifactsWhenDxStylesSourceIsDeleted() {
  const tempRootBase = join(process.cwd(), ".tmp", "dx-styles-build-tests");
  await mkdir(tempRootBase, { recursive: true });
  const packageRoot = await mkdtemp(join(tempRootBase, "build-source-delete-"));

  try {
    const srcRoot = join(packageRoot, "src");
    const entryPath = join(srcRoot, "index.ts");
    const stylesPath = join(srcRoot, "styles.ts");

    await mkdir(srcRoot, { recursive: true });
    await writeFile(
      join(packageRoot, "package.json"),
      JSON.stringify(
        {
          name: "dx-styles-build-source-delete-fixture",
          private: true,
          type: "module",
        },
        null,
        2,
      ),
    );
    await writeFile(
      stylesPath,
      [
        'import { css } from "dx-styles";',
        "",
        'export const className = css({ color: "red" });',
        "",
      ].join("\n"),
    );
    await writeFile(entryPath, ['export { className } from "./styles";', ""].join("\n"));
    await linkDxStylesFixtureDependency(packageRoot);

    runSharedLibraryBuild(packageRoot);

    assert.equal(existsSync(join(packageRoot, "dist/styles.css")), true);
    assert.equal(existsSync(join(packageRoot, "dist/styles.js")), true);

    await rm(stylesPath, { force: true });
    await writeFile(entryPath, ['export const className = "plain";', ""].join("\n"));

    runSharedLibraryBuild(packageRoot);

    const rebuiltCode = await readFile(join(packageRoot, "dist/index.js"), "utf8");
    const rebuiltModule = await importBuiltModule(packageRoot, "index.js", isBuiltClassNameModule);

    assert.equal(existsSync(join(packageRoot, "dist/styles.css")), false);
    assert.equal(existsSync(join(packageRoot, "dist/styles.js")), false);
    assert.equal(rebuiltCode.includes("./styles.js"), false);
    assert.equal(rebuiltModule.className, "plain");
  } finally {
    await rm(packageRoot, { force: true, recursive: true });
  }
}

async function testSharedLibraryBuildPreservesIgnoredSourceDeclarations() {
  const tempRootBase = join(process.cwd(), ".tmp", "dx-styles-build-tests");
  await mkdir(tempRootBase, { recursive: true });
  const packageRoot = await mkdtemp(join(tempRootBase, "build-ignored-declarations-"));

  try {
    const srcRoot = join(packageRoot, "src");
    const outRoot = join(packageRoot, "dist");
    await mkdir(srcRoot, { recursive: true });
    await mkdir(outRoot, { recursive: true });
    await writeFile(
      join(packageRoot, "package.json"),
      JSON.stringify({
        name: "dx-styles-ignored-declarations-fixture",
        private: true,
        type: "module",
        sharedLibBuild: { ignoredSourceFiles: ["src/contract.ts", "src/contract.js"] },
      }),
    );
    await writeFile(join(srcRoot, "index.ts"), 'export { value } from "./contract.js";');
    const source = 'export const value = "contract";';
    const declaration = 'export declare const value = "contract";';
    await writeFile(join(srcRoot, "contract.ts"), source);
    await writeFile(join(srcRoot, "contract.js"), source);
    await writeFile(join(outRoot, "contract.d.ts"), declaration);
    await writeFile(join(outRoot, "orphan.d.ts"), "export declare const orphan: string;");

    runSharedLibraryBuild(packageRoot);
    runSharedLibraryBuild(packageRoot);
    assert.equal(await readFile(join(outRoot, "contract.d.ts"), "utf8"), declaration);
    assert.equal(existsSync(join(outRoot, "contract.js")), true);
    assert.equal(existsSync(join(outRoot, "orphan.d.ts")), false);

    await rm(join(srcRoot, "contract.ts"));
    await rm(join(srcRoot, "contract.js"));
    await writeFile(join(srcRoot, "index.ts"), 'export const value = "plain";');
    runSharedLibraryBuild(packageRoot);
    assert.equal(existsSync(join(outRoot, "contract.d.ts")), false);
    assert.equal(existsSync(join(outRoot, "contract.js")), false);
  } finally {
    await rm(packageRoot, { force: true, recursive: true });
  }
}

// The documented shape of an atom class name (docs/atomic-output.md).
const ATOM_SHAPE = /^dx-(?:[0-9a-y][0-9a-z]|z[0-9a-z]{7})(?:[0-9a-z]{7})?_[0-9a-z]{8}$/u;

function readExportedClassName(code: string, name: string): string {
  const match = new RegExp(`export const ${name} = "([^"]*)"`, "u").exec(code);
  assert.ok(match, code);
  return match[1];
}

function readAtoms(className: string): string[] {
  return className.split(" ").filter((token) => ATOM_SHAPE.test(token));
}

function readAtomKeyLength(atom: string): number {
  return atom.slice("dx-".length, atom.indexOf("_")).length;
}

/** The innermost rules of a stylesheet whose selector names the class. */
function readRulesOf(cssText: string, className: string): string[] {
  return Array.from(cssText.matchAll(/([^{}]+)\{([^{}]*)\}/gu))
    .filter(([, selector]) => new RegExp(`\\.${className}(?![\\w-])`, "u").test(selector))
    .map(([rule]) => rule.trim());
}

function readSelectorOf(cssText: string, className: string): string {
  const [rule] = readRulesOf(cssText, className);
  assert.ok(rule, `no rule for ${className} in ${cssText}`);
  return rule.slice(0, rule.indexOf("{")).trim();
}

/**
 * Class-level specificity of a selector by the CSS definition: classes,
 * attributes and pseudo-classes, where `:not(x)` and `:is(x)` count as their
 * argument and `:where()` counts as nothing.
 */
function countClassSpecificity(selector: string): number {
  const withoutWhere = selector.replace(/:where\([^)]*\)/gu, "");
  const classes = withoutWhere.match(/\.[\w-]+/gu)?.length ?? 0;
  const attributes = withoutWhere.match(/\[[^\]]*\]/gu)?.length ?? 0;
  const pseudoClasses =
    withoutWhere.match(/(?<!:):(?!:)(?!not\(|is\(|where\()[\w-]+/gu)?.length ?? 0;

  return classes + attributes + pseudoClasses;
}

function readAtomFor(cssText: string, className: string, declaration: string): string {
  const atom = readAtoms(className).find((candidate) =>
    readRulesOf(cssText, candidate).some((rule) => rule.includes(`{${declaration}`)),
  );
  assert.ok(atom, `no atom for ${declaration} in ${className}\n${cssText}`);
  return atom;
}

function readSpecificityOf(cssText: string, className: string, declaration: string): number {
  return countClassSpecificity(
    readSelectorOf(cssText, readAtomFor(cssText, className, declaration)),
  );
}

async function testSemanticOutputIsUnchanged() {
  const source = `
    import { createTheme, createTokenContract, css, keyframes, recipe, slotRecipe } from "dx-styles";

    const spin = keyframes({ from: { opacity: 0 }, to: { opacity: 1 } });
    const vars = createTokenContract({ color: { fg: null } }, { prefix: "app" });
    export const theme = createTheme(vars, { color: { fg: "black" } });

    export const base = css({
      color: "red",
      padding: 4,
      animationName: spin,
      "&:hover": { color: "blue" },
      "@media (width >= 40rem)": { padding: 8 },
    });

    export const button = recipe({
      base: { display: "flex" },
      variants: { tone: { accent: { color: "green" }, muted: { color: "gray" } } },
      compoundVariants: [{ tone: "accent", css: { fontWeight: 700 } }],
      defaultVariants: { tone: "accent" },
    });

    export const card = slotRecipe({
      slots: ["root", "title"],
      base: { root: { display: "grid" }, title: { margin: 0 } },
      variants: { size: { sm: { title: { fontSize: 12 } } } },
    });
  `;

  for (const minifyClassNames of [false, true]) {
    const withoutOption = await runWywTransform(source, "semantic-default.ts", { minifyClassNames });
    const semantic = await runWywTransform(source, "semantic-default.ts", {
      minifyClassNames,
      output: "semantic",
    });

    assert.equal(semantic.code, withoutOption.code);
    assert.equal(semantic.cssText, withoutOption.cssText);
    assert.equal(ATOM_SHAPE.test(readExportedClassName(semantic.code, "base")), false);
  }
}

async function testAtomicCssEmitsOneAtomPerDeclaration() {
  const result = await runWywTransform(
    `
      import { css } from "dx-styles";

      export const first = css({ color: "red", padding: 4 });
      export const second = css({ color: "blue" });
      export const conditional = css({
        "&:hover": { color: "red" },
        "@media (width >= 40rem)": { color: "red" },
      });
      export const custom = css({
        "--accent": "red",
        "&:hover": { "--accent": "blue" },
      });
    `,
    "atomic-basic/styles.ts",
    { output: "atomic" },
  );
  const cssText = result.cssText ?? "";
  const first = readExportedClassName(result.code, "first");
  const second = readExportedClassName(result.code, "second");

  assert.equal(readAtoms(first).length, 2, first);
  assert.equal(readAtoms(second).length, 1, second);
  assert.ok(cssText.includes(`.${readAtomFor(cssText, first, "color:red;")}{color:red;}`), cssText);
  assert.ok(cssText.includes(`.${readAtomFor(cssText, first, "padding:4px;")}{padding:4px;}`), cssText);
  assert.notEqual(readAtomFor(cssText, first, "color:red;"), readAtoms(second)[0]);

  // A declaration without a condition has a 2-character key, with a condition 9.
  readAtoms(first).forEach((atom) => assert.equal(readAtomKeyLength(atom), 2, atom));
  const conditional = readAtoms(readExportedClassName(result.code, "conditional"));
  assert.equal(conditional.length, 2);
  conditional.forEach((atom) => assert.equal(readAtomKeyLength(atom), 9, atom));
  // A custom property is outside the code table: 8 characters, 15 with a condition.
  assert.deepEqual(
    readAtoms(readExportedClassName(result.code, "custom")).map(readAtomKeyLength).sort(),
    [15, 8],
  );

  // No rule carries the class of a style: its declarations live in the atoms.
  assert.equal(readRulesOf(cssText, first.split(" ")[0]).length, 0, cssText);
  assert.match(first, /^first_\S+ /u);
}

async function testAtomicNamesDependOnlyOnTheDeclaration() {
  const one = await runWywTransform(
    `
      import { css } from "dx-styles";
      export const panel = css({
        color: "red",
        backgroundImage: "url(./a.png)",
        cursor: "url(icon.svg), auto",
        listStyleImage: "url(/marker.svg)",
      });
    `,
    "atomic-names/one/panel.ts",
    { output: "atomic" },
  );
  const two = await runWywTransform(
    `
      import { css } from "dx-styles";
      export const otherName = css({
        color: "red",
        backgroundImage: "url(./a.png)",
        cursor: "url(icon.svg), auto",
        listStyleImage: "url(/marker.svg)",
      });
    `,
    "atomic-names/two/other.ts",
    { displayName: false, minifyClassNames: true, output: "atomic" },
  );
  const oneCss = one.cssText ?? "";
  const twoCss = two.cssText ?? "";
  const onePanel = readExportedClassName(one.code, "panel");
  const twoPanel = readExportedClassName(two.code, "otherName");
  const oneColor = readAtomFor(oneCss, onePanel, "color:red;");
  const twoColor = readAtomFor(twoCss, twoPanel, "color:red;");

  assert.equal(oneColor, twoColor);
  assert.deepEqual(readRulesOf(oneCss, oneColor), readRulesOf(twoCss, twoColor));

  // One relative url() in two directories names two different images.
  const oneImage = readAtomFor(oneCss, onePanel, "background-image:");
  const twoImage = readAtomFor(twoCss, twoPanel, "background-image:");
  assert.notEqual(oneImage, twoImage);
  // So does a relative url() without a leading dot; a root-relative one does not.
  assert.notEqual(
    readAtomFor(oneCss, onePanel, "cursor:url(icon.svg),auto;"),
    readAtomFor(twoCss, twoPanel, "cursor:url(icon.svg),auto;"),
  );
  assert.equal(
    readAtomFor(oneCss, onePanel, "list-style-image:url(/marker.svg);"),
    readAtomFor(twoCss, twoPanel, "list-style-image:url(/marker.svg);"),
  );
}

async function testAtomicCustomPropertiesKeepTheirCase() {
  const result = await runWywTransform(
    `
      import { css } from "dx-styles";

      const upper = css({ "--accentColor": "red" });
      const lower = css({ "--accentcolor": "blue" });
      export const both = css(upper, lower, { color: "var(--accentColor)" });
    `,
    "atomic-custom-case.ts",
    { output: "atomic" },
  );
  const both = readExportedClassName(result.code, "both");

  assert.deepEqual(readAtomDeclarations(result.cssText ?? "", both), [
    "--accentColor:red;",
    "--accentcolor:blue;",
    "color:var(--accentColor);",
  ]);
}

async function testAtomicSelectorsMatchTheSemanticModel() {
  const source = `
    import { css } from "dx-styles";

    export const page = css({
      color: "black",
      ":global(body)": { margin: 0 },
      "& :global(.dark)": { color: "white" },
    });
    export const labelled = css({ '&[data-label="a  b"]': { color: "teal" } });
    export const ampersand = css({
      "&:hover": { color: "blue" },
      '[data-label="&"] &:hover': { color: "red" },
    });
  `;
  const semantic = await runWywTransform(source, "atomic-selectors.ts");
  const atomic = await runWywTransform(source, "atomic-selectors.ts", { output: "atomic" });
  const semanticCss = semantic.cssText ?? "";
  const atomicCss = atomic.cssText ?? "";
  const page = readExportedClassName(atomic.code, "page");

  // A :global() selector without & is a global rule in both models.
  const [globalRule] = /body\s*\{[^}]*\}/u.exec(semanticCss) ?? [];
  assert.ok(globalRule, semanticCss);
  assert.ok(atomicCss.includes(globalRule), atomicCss);
  assert.deepEqual(readAtomDeclarations(atomicCss, page), ["color:black;", "color:white;"]);
  assert.match(readSelectorOf(atomicCss, readAtomFor(atomicCss, page, "color:white;")), /^\.dark \.dx-/u);
  // Whitespace inside a quoted attribute value is part of the value.
  assert.match(
    readSelectorOf(
      atomicCss,
      readAtomFor(atomicCss, readExportedClassName(atomic.code, "labelled"), "color:teal;"),
    ),
    /\[data-label="a {2}b"\]$/u,
  );
  // An ampersand inside an attribute value is text, not the styled element.
  const ampersand = readExportedClassName(atomic.code, "ampersand");
  const ampersandSelector = readSelectorOf(
    atomicCss,
    readAtomFor(atomicCss, ampersand, "color:red;"),
  );
  assert.match(ampersandSelector, /^\[data-label="&"\] (?:\.dx-[\w-]+)+:hover$/u);
  assert.equal(
    countClassSpecificity(ampersandSelector),
    readSpecificityOf(atomicCss, ampersand, "color:blue;") + 1,
  );
}

async function testAtomicStyleReferencesInsideIsAndWhere() {
  const source = `
    import { css } from "dx-styles";

    export const quiet = css({ ":where(&)": { color: "red" } });
    export const matched = css({ ":is(&)": { color: "red" } });
    export const nested = css({ ":is(.dark :where(&))": { color: "white" } });
    export const themed = css({ ":is(.dark &)": { color: "white" } });
    export const descendant = css({ ".dark &": { color: "white" } });
    export const ordered = css({
      color: "black",
      ":where(&)": { color: "gray" },
      "@media (width >= 40rem)": { color: "red" },
      ":is(&):hover": { color: "blue" },
    });
  `;
  const semanticCss = (await runWywTransform(source, "atomic-is-where.ts")).cssText ?? "";
  const atomic = await runWywTransform(source, "atomic-is-where.ts", { output: "atomic" });
  const atomicCss = atomic.cssText ?? "";
  const selectorFor = (name: string, declaration: string) =>
    readSelectorOf(
      atomicCss,
      readAtomFor(atomicCss, readExportedClassName(atomic.code, name), declaration),
    );

  assert.ok(semanticCss.includes(":where(.quiet_"), semanticCss);
  assert.match(selectorFor("quiet", "color:red;"), /^:where\((?:\.dx-[\w-]+)+\)$/u);
  assert.equal(countClassSpecificity(selectorFor("quiet", "color:red;")), 0);
  assert.match(selectorFor("matched", "color:red;"), /^:is\((?:\.dx-[\w-]+)+\)$/u);
  assert.ok(countClassSpecificity(selectorFor("matched", "color:red;")) >= 1);
  assert.match(
    selectorFor("nested", "color:white;"),
    /^:is\(\.dark :where\((?:\.dx-[\w-]+)+\)\)$/u,
  );
  assert.equal(countClassSpecificity(selectorFor("nested", "color:white;")), 1);
  // :is() takes the specificity of its argument (Selectors Level 4, 16.1), so
  // `:is(.dark &)` weighs as much as `.dark &`.
  assert.match(
    selectorFor("themed", "color:white;"),
    /^:is\(\.dark (?:\.dx-[\w-]+)+\)$/u,
  );
  assert.equal(
    countClassSpecificity(selectorFor("themed", "color:white;")),
    countClassSpecificity(selectorFor("descendant", "color:white;")),
  );

  // The cascade of the semantic model: `:where(&)` loses to the plain style,
  // and the pseudo-class of `:is(&):hover` belongs to the styled element.
  const ordered = readExportedClassName(atomic.code, "ordered");
  const specificity = (declaration: string) =>
    readSpecificityOf(atomicCss, ordered, declaration);
  assert.ok(specificity("color:gray;") < specificity("color:black;"));
  assert.ok(specificity("color:blue;") > specificity("color:red;"));

  // A reference that does not select the styled element still fails, with its place.
  await assertAtomicBuildFails(
    `export const outside = css({ ":not(&)": { color: "red" } });`,
    "atomic-errors/not-the-style.ts",
    /atomic-errors\/not-the-style\.ts: css\(\) "outside" uses the selector ":not\(\.outside_\w+\)".*output: "semantic"/su,
  );
  await assertAtomicBuildFails(
    `export const parent = css({ ":has(&)": { color: "red" } });`,
    "atomic-errors/has-the-style.ts",
    /atomic-errors\/has-the-style\.ts: css\(\) "parent" uses the selector ":has\(\.parent_\w+\)".*does not select the element of the style.*output: "semantic"/su,
  );
  await assertAtomicBuildFails(
    `export const either = css({ ":is(&, .card)": { color: "red" } });`,
    "atomic-errors/is-with-others.ts",
    /atomic-errors\/is-with-others\.ts: css\(\) "either" uses the selector ":is\(\.either_\w+, ?\.card\)".*does not select the element of the style.*output: "semantic"/su,
  );
}

/**
 * Specificity (a, b, c) of a compound-only or descendant selector without
 * functional pseudo-classes, by Selectors Level 4 §16: IDs; classes,
 * attributes and pseudo-classes; type selectors and pseudo-elements.
 */
function countSpecificity(selector: string): [number, number, number] {
  assert.doesNotMatch(selector, /:(?:not|is|where|has)\(/u, selector);
  const withoutAttributes = selector.replace(/\[[^\]]*\]/gu, "[]");
  const ids = withoutAttributes.match(/#[\w-]+/gu)?.length ?? 0;
  const types =
    (withoutAttributes.match(/(?:^|[\s>+~])[a-z][\w-]*/giu)?.length ?? 0) +
    (withoutAttributes.match(/::[\w-]+/gu)?.length ?? 0);

  return [ids, countClassSpecificity(selector), types];
}

function compareSpecificity(left: [number, number, number], right: [number, number, number]) {
  return left[0] - right[0] || left[1] - right[1] || left[2] - right[2];
}

// A known limit of the atomic model (docs/atomic-output.md, "Rules that style
// other elements"): a rule of one style for another element ties with that
// element's own atom, so the order of the rules decides, not the model.
async function testAtomicRulesForOtherElementsTieWithTheirOwnAtoms() {
  const result = await runWywTransform(
    `
      import { css } from "dx-styles";

      export const list = css({ "& [data-on]": { opacity: 0.25 } });
      export const item = css({ "&[data-on]": { opacity: 0.5 } });
    `,
    "atomic-other-elements-order.ts",
    { output: "atomic" },
  );
  const cssText = result.cssText ?? "";
  const listSelector = readSelectorOf(
    cssText,
    readAtomFor(cssText, readExportedClassName(result.code, "list"), "opacity:0.25;"),
  );
  const itemSelector = readSelectorOf(
    cssText,
    readAtomFor(cssText, readExportedClassName(result.code, "item"), "opacity:0.5;"),
  );

  assert.match(listSelector, /^\.dx-[\w-]+ \[data-on\]$/u);
  assert.match(itemSelector, /^\.dx-[\w-]+\[data-on\]$/u);
  assert.deepEqual(countSpecificity(listSelector), [0, 2, 0]);
  assert.deepEqual(countSpecificity(itemSelector), [0, 2, 0]);
}

// A known limit of the atomic model (docs/atomic-output.md, "Rules that style
// other elements"): the shorthand of an ancestor's rule wins over the element's
// own longhand in the semantic model and loses to it in the atomic model.
async function testAtomicRulesForOtherElementsLoseToOwnLonghands() {
  const source = `
    import { css } from "dx-styles";

    export const toolbar = css({ "& span": { padding: 4 } });
    export const label = css({ paddingLeft: 8 });
  `;
  const semantic = await runWywTransform(source, "atomic-other-elements-specificity.ts");
  const semanticCss = semantic.cssText ?? "";
  const semanticToolbar = countSpecificity(
    readSelectorOf(semanticCss, readExportedClassName(semantic.code, "toolbar")),
  );
  const semanticLabel = countSpecificity(
    readSelectorOf(semanticCss, readExportedClassName(semantic.code, "label")),
  );

  assert.deepEqual(semanticToolbar, [0, 1, 1]);
  assert.deepEqual(semanticLabel, [0, 1, 0]);
  assert.ok(compareSpecificity(semanticToolbar, semanticLabel) > 0);

  const atomic = await runWywTransform(source, "atomic-other-elements-specificity.ts", {
    output: "atomic",
  });
  const atomicCss = atomic.cssText ?? "";
  const atomicToolbar = countSpecificity(
    readSelectorOf(
      atomicCss,
      readAtomFor(atomicCss, readExportedClassName(atomic.code, "toolbar"), "padding:4px;"),
    ),
  );
  const atomicLabel = countSpecificity(
    readSelectorOf(
      atomicCss,
      readAtomFor(atomicCss, readExportedClassName(atomic.code, "label"), "padding-left:8px;"),
    ),
  );

  assert.deepEqual(atomicToolbar, [0, 1, 1]);
  assert.deepEqual(atomicLabel, [0, 3, 0]);
  assert.ok(compareSpecificity(atomicToolbar, atomicLabel) < 0);
}

// The order check compares the declarations a style sets on its own element:
// a rule of the same style for a descendant, a child or a sibling is not on
// that element, so it builds in the atomic model as in the semantic one.
async function testAtomicOrderCheckSkipsRulesForOtherElements() {
  const source = `
    import { css, recipe } from "dx-styles";

    export const box = css({
      paddingTop: 8,
      "& span": { padding: 4 },
      "& > summary": { padding: 2 },
      "& + *": { padding: 1 },
      "&:hover": { color: "blue" },
      "& a:hover": { color: "navy" },
    });
    export const button = recipe({
      base: { paddingTop: 8 },
      variants: { size: { small: { "& svg": { padding: 0 } } } },
    });
  `;

  await runWywTransform(source, "atomic-other-elements-check.ts");
  const atomic = await runWywTransform(source, "atomic-other-elements-check.ts", {
    output: "atomic",
  });
  const atomicCss = atomic.cssText ?? "";

  assert.match(
    readSelectorOf(
      atomicCss,
      readAtomFor(atomicCss, readExportedClassName(atomic.code, "box"), "padding:4px;"),
    ),
    /^\.dx-[\w-]+ span$/u,
  );

  // A selector whose subject is the styled element stays in the check.
  await assertAtomicBuildFails(
    `export const box = css({ paddingTop: 8, ".dark &": { padding: 4 } });`,
    "atomic-errors/own-element-in-context.ts",
    /"padding-top: 8px".*"padding: 4px" under "\.dark &"/su,
  );
}

async function testAtomicOrderRules() {
  const result = await runWywTransform(
    `
      import { css } from "dx-styles";

      export const box = css({
        color: "black",
        padding: 0,
        paddingTop: 4,
        userSelect: "none",
        "&:hover": { color: "blue" },
        "&:focus-visible": { color: "teal" },
        "&:active": { color: "navy" },
        "&:disabled": { color: "gray" },
        "@media (width >= 40rem)": { color: "red" },
      });

      export const guarded = css({
        "&:hover:not(:disabled)": { color: "royalblue" },
        "&:active:not(:disabled)": { color: "midnightblue" },
      });

      export const rtl = css({ $rtl: true, paddingLeft: 4 });
    `,
    "atomic-rules.ts",
    { output: "atomic" },
  );
  const cssText = result.cssText ?? "";
  const box = readExportedClassName(result.code, "box");
  const specificity = (declaration: string) => readSpecificityOf(cssText, box, declaration);

  assert.ok(specificity("color:blue;") > specificity("color:black;"));
  assert.ok(specificity("color:red;") > specificity("color:black;"));
  assert.ok(specificity("padding-top:4px;") > specificity("padding:0;"));
  assert.ok(specificity("color:blue;") < specificity("color:teal;"));
  assert.ok(specificity("color:teal;") < specificity("color:navy;"));
  assert.ok(specificity("color:navy;") < specificity("color:gray;"));
  // A pseudo-class of the base wins over the base inside @media.
  assert.ok(specificity("color:blue;") > specificity("color:red;"));

  // r = 1 + L + 4·A + 8·P classes, L the level of the property among the
  // shorthands it is nested in: background-color 1 (in background), padding-left
  // 2 (in padding and padding-inline), border-top-color 3 (in border-inline-color).
  const levels = await runWywTransform(
    `
      import { css } from "dx-styles";

      export const levels = css({
        backgroundColor: "red",
        paddingLeft: 4,
        borderTopColor: "blue",
        "@media (width >= 40rem)": { borderTopLeftRadius: 4 },
        "&:hover": { corner: "8px round" },
      });
    `,
    "atomic-levels.ts",
    { output: "atomic" },
  );
  const levelsCss = levels.cssText ?? "";
  const levelsClass = readExportedClassName(levels.code, "levels");
  const levelSpecificity = (declaration: string) =>
    readSpecificityOf(levelsCss, levelsClass, declaration);
  assert.equal(levelSpecificity("background-color:red;"), 2);
  assert.equal(levelSpecificity("padding-left:4px;"), 3);
  assert.equal(levelSpecificity("border-top-color:blue;"), 4);
  // A longhand of level 3 inside @media: 1 + 3 + 4 = 8 classes; a shorthand of
  // level 0 under :hover: 1 + 8 classes and the pseudo-class.
  assert.equal(levelSpecificity("border-top-left-radius:4px;"), 8);
  assert.equal(levelSpecificity("corner:8px round;"), 10);

  // `:disabled` inside `:not()` adds its specificity, not the rank of :disabled.
  const guarded = readExportedClassName(result.code, "guarded");
  const guardedHover = readSpecificityOf(cssText, guarded, "color:royalblue;");
  assert.equal(guardedHover, specificity("color:blue;") + 1);
  assert.ok(guardedHover < specificity("color:teal;"));
  assert.ok(readSpecificityOf(cssText, guarded, "color:midnightblue;") > guardedHover);

  // Atoms pass through the WyW preprocessor: prefixes and :dir(rtl) stay.
  assert.ok(
    readRulesOf(cssText, readAtomFor(cssText, box, "-webkit-user-select:none;")).length > 0,
    cssText,
  );
  const rtl = readExportedClassName(result.code, "rtl");
  assert.ok(
    readAtoms(rtl).some((atom) => /^(?:\.[\w-]+)+:dir\(rtl\)$/u.test(readSelectorOf(cssText, atom))),
    cssText,
  );
}

async function assertAtomicBuildFails(source: string, fixtureName: string, message: RegExp) {
  await assert.rejects(
    runWywTransform(`import { css, recipe, slotRecipe } from "dx-styles";\n${source}`, fixtureName, {
      output: "atomic",
    }),
    message,
  );
}

async function testAtomicOrderErrors() {
  await assertAtomicBuildFails(
    `export const link = css({ "&:active": { color: "navy" }, "&:hover": { color: "blue" } });`,
    "atomic-errors/active-before-hover.ts",
    /atomic-errors\/active-before-hover\.ts: css\(\) "link" sets "color: navy" under "&:active".*"color: blue" under "&:hover".*pseudo-class rank decides.*reorder/su,
  );
  await assertAtomicBuildFails(
    `export const box = css({ paddingTop: 4, padding: 0 });`,
    "atomic-errors/longhand-first.ts",
    /"padding-top: 4px".*"padding: 0".*a longhand wins over its shorthand.*reorder/su,
  );
  await assertAtomicBuildFails(
    `export const grid = css({
      "@media (min-width: 40rem)": { gap: 8 },
      "@media (min-width: 64rem)": { gap: 16 },
    });`,
    "atomic-errors/overlapping-media.ts",
    /"gap: 8px" under "@media \(min-width: ?40rem\) &".*"gap: 16px".*overlapping @media.*do not overlap/su,
  );
  await assertAtomicBuildFails(
    `export const button = recipe({
      base: { paddingTop: 4 },
      variants: { size: { lg: { padding: 8 } } },
    });`,
    "atomic-errors/recipe-longhand.ts",
    /recipe\(\) "button" base sets "padding-top: 4px".*recipe\(\) "button" variant "size\.lg" sets "padding: 8px"/su,
  );
  await assertAtomicBuildFails(
    `export const button = recipe({
      base: { "&:disabled": { color: "gray" } },
      variants: { tone: { accent: { "&:hover": { color: "blue" } } } },
    });`,
    "atomic-errors/recipe-disabled.ts",
    /base sets "color: gray" under "&:disabled".*variant "tone\.accent" sets "color: blue" under "&:hover".*move the "&:disabled" declaration of "color" from the recipe base into each variant that sets "&:hover" on this property, after its "&:hover"/su,
  );
  await assertAtomicBuildFails(
    `export const card = slotRecipe({
      slots: ["root", "icon"],
      base: { icon: { "&:disabled": { color: "gray" } } },
      variants: { tone: { accent: { icon: { "&:hover": { color: "blue" } } } } },
    });`,
    "atomic-errors/slot-disabled.ts",
    /slotRecipe\(\) "card" base slot "icon" sets "color: gray".*variant "tone\.accent" slot "icon" sets "color: blue".*move the "&:disabled" declaration/su,
  );
  await assertAtomicBuildFails(
    `export const frame = css({ borderTop: "1px solid", borderColor: "red" });`,
    "atomic-errors/border-families.ts",
    /"border-top" and "border-color" have no order rule/su,
  );
  // In a vertical writing mode block-size is the width and inline-start a top or bottom side.
  await assertAtomicBuildFails(
    `export const vertical = css({ blockSize: 10, width: 20 });`,
    "atomic-errors/vertical-size.ts",
    /"block-size: 10px".*"width: 20px".*"width" is physical and "block-size" flow-relative/su,
  );
  await assertAtomicBuildFails(
    `export const vertical = css({ paddingInlineStart: 4, paddingTop: 8 });`,
    "atomic-errors/vertical-side.ts",
    /"padding-top" is physical and "padding-inline-start" flow-relative/su,
  );
  // A shorthand also resets the properties it cannot set: border resets border-image.
  await assertAtomicBuildFails(
    `export const framed = css({ borderImage: "url(/a.png) 30", border: "1px solid red" });`,
    "atomic-errors/border-resets-image.ts",
    /"border-image: url\(\/a\.png\) 30".*"border: 1px solid red".*a longhand wins over/su,
  );
  await assertAtomicBuildFails(
    `export const arrow = css({ markerStart: "url(#arrow)", marker: "none" });`,
    "atomic-errors/marker.ts",
    /"marker-start: url\(#arrow\)".*"marker: none".*a longhand wins over its shorthand/su,
  );
  await assertAtomicBuildFails(
    `export const text = css({ fontKerning: "none", font: "16px serif" });`,
    "atomic-errors/font-resets-kerning.ts",
    /"font-kerning: none".*"font: 16px serif".*a longhand wins over its shorthand/su,
  );
  // A checked and required box that is not enabled matches both.
  await assertAtomicBuildFails(
    `export const box = css({
      "&:checked:required": { color: "green" },
      "&:not(:is(:checked, :indeterminate):enabled)": { color: "red" },
    });`,
    "atomic-errors/negated-compound.ts",
    /"color: green" under "&:checked:required".*"color: red".*no order rule/su,
  );
  // Two spellings of one attribute value are one condition.
  await assertAtomicBuildFails(
    `export const escaped = css({
      '&[data-state="open"]': { color: "red" },
      '&[data-state="\\\\6f pen"]': { color: "blue" },
    });`,
    "atomic-errors/attribute-escape.ts",
    /"color: red" under "&\[data-state="open"\]".*"color: blue".*no order rule/su,
  );
  await assertAtomicBuildFails(
    `export const typed = css({
      '&[type="text"]': { color: "red" },
      '&[type="TEXT"]': { color: "blue" },
    });`,
    "atomic-errors/attribute-case.ts",
    /"color: red" under "&\[type="text"\]".*"color: blue".*no order rule/su,
  );
  // Each value of a fallback array keeps its own !important: with :active and
  // :hover at once the semantic model applies the later important 20px, the
  // atomic model the important 10px of the higher pseudo-class rank.
  await assertAtomicBuildFails(
    `export const sized = css({
      "&:active": { width: ["10px !important", "20px"] },
      "&:hover": { width: ["10px", "20px !important"] },
    });`,
    "atomic-errors/fallback-important.ts",
    /"width: 10px !important" under "&:active".*"width: 20px !important" under "&:hover".*The semantic model applies "&:hover".*pseudo-class rank decides.*it would apply "&:active"/su,
  );
  // :host() and :host-context() weigh a pseudo-class plus their argument (CSS
  // Shadow, 3.2.3): under a host with the classes a and b the semantic model
  // applies the context rule while hovered, the atomic model :hover.
  await assertAtomicBuildFails(
    `export const hosted = css({ ":host(.a.b) &": { color: "red" }, "&:hover": { color: "blue" } });`,
    "atomic-errors/host-argument.ts",
    /css\(\) "hosted" sets "color: red" under ":host\(\.a\.b\) &".*"color: blue" under "&:hover".*The semantic model applies ":host\(\.a\.b\) &".*it would apply "&:hover"/su,
  );
  await assertAtomicBuildFails(
    `export const themed = css({ ":host-context(.a.b) &": { color: "red" }, "&:hover": { color: "blue" } });`,
    "atomic-errors/host-context-argument.ts",
    /The semantic model applies ":host-context\(\.a\.b\) &".*it would apply "&:hover"/su,
  );
  // ::slotted() weighs a pseudo-element plus its argument (CSS Shadow, 3.2.4).
  await assertAtomicBuildFails(
    `export const slot = css({
      "&::slotted(.a.b)": { color: "red" },
      "&:hover::slotted(*)": { color: "blue" },
    });`,
    "atomic-errors/slotted-argument.ts",
    /The semantic model applies "&::slotted\(\.a\.b\)".*it would apply "&:hover::slotted\(\*\)"/su,
  );
  await assertAtomicBuildFails(
    `export const layered = css({ "@layer base": { color: "red" } });`,
    "atomic-errors/layer.ts",
    /css\(\) "layered" uses "@layer base".*Move this rule to a regular stylesheet/su,
  );
  await assertAtomicBuildFails(
    `export const scoped = css({ "@scope (.card)": { color: "red" } });`,
    "atomic-errors/scope.ts",
    /uses "@scope \(\.card\)"/su,
  );

  await assert.rejects(
    runWywTransform(
      `import { css } from "dx-styles";\nexport const plain = css({ color: "red" });`,
      "atomic-errors/unknown-output.ts",
      { output: "atoms" as "atomic" },
    ),
    /processors\.dxStyles\.output must be "semantic" or "atomic", got "atoms"/u,
  );
}

async function testAtomicBuildsWithAnyPreprocessor() {
  // WyW passes its preprocessor option to the extractor, not to processors, so
  // the atomic model builds whatever it is; a preprocessor key in the plugin
  // options, where a WyW config file puts it, is not that option.
  const source = `
    import { css } from "dx-styles";
    export const plain = css({ color: "red", "&:hover": { color: "blue" } });
  `;
  const variants: Parameters<typeof runWywTransform>[2][] = [
    { output: "atomic", preprocessor: "none" },
    { output: "atomic", preprocessor: (selector, cssText) => `${selector}{${cssText}}` },
    { output: "atomic", pluginOptions: { preprocessor: "none" } },
  ];

  for (const options of variants) {
    const result = await runWywTransform(source, "atomic-preprocessor.ts", options);
    const atoms = readAtoms(readExportedClassName(result.code, "plain"));
    assert.equal(atoms.length, 2);
    for (const atom of atoms) {
      assert.ok((result.cssText ?? "").includes(`.${atom}`), `${atom} has no rule`);
    }
  }
}

async function testAtomicPhysicalAndFlowRelativeHint() {
  const reason =
    "the writing mode is not known at build time, so they can set the same physical property";
  await assertAtomicBuildFails(
    `export const toolbar = css({ marginTop: 8, marginInlineStart: 4 });`,
    "atomic-errors/physical-margin.ts",
    new RegExp(
      `"margin-top" is physical and "margin-inline-start" flow-relative, and ${reason}: write both in one system, "margin-block-start" instead of "margin-top", or "margin-left" instead of "margin-inline-start" if the style does not need to follow the writing direction`,
      "su",
    ),
  );
  await assertAtomicBuildFails(
    `export const toast = css({ position: "fixed", top: 0, insetInlineEnd: 0 });`,
    "atomic-errors/physical-inset.ts",
    new RegExp(
      `"top" is physical and "inset-inline-end" flow-relative, and ${reason}: write both in one system, "inset-block-start" instead of "top", or "right" instead of "inset-inline-end"`,
      "su",
    ),
  );
  await assertAtomicBuildFails(
    `export const panel = css({ height: 40, inlineSize: 200 });`,
    "atomic-errors/physical-size.ts",
    new RegExp(
      `"height" is physical and "inline-size" flow-relative, and ${reason}: write both in one system, "block-size" instead of "height", or "width" instead of "inline-size"`,
      "su",
    ),
  );

  // A physical longhand is nested in a flow-relative shorthand that sets it in
  // some writing mode, so the later longhand wins in both models wherever they
  // set one side, and the earlier one is a build error.
  const longhandLater = await runWywTransform(
    `
      import { css } from "dx-styles";

      export const toolbar = css({ marginInline: 4, marginTop: 8 });
      export const padded = css({ paddingInline: 4, paddingTop: 8 });
      export const frame = css({ borderInline: "1px solid red", borderTopColor: "blue" });
    `,
    "atomic-physical-longhand-later.ts",
    { output: "atomic" },
  );
  const longhandLaterCss = longhandLater.cssText ?? "";
  const toolbar = readExportedClassName(longhandLater.code, "toolbar");
  assert.ok(
    readSpecificityOf(longhandLaterCss, toolbar, "margin-top:8px;") >
      readSpecificityOf(longhandLaterCss, toolbar, "margin-inline:4px;"),
    longhandLaterCss,
  );
  ["padding-inline:4px;", "padding-top:8px;", "border-top-color:blue;"].forEach(
    (declaration) =>
      assert.ok(longhandLaterCss.includes(declaration), longhandLaterCss),
  );
  await assertAtomicBuildFails(
    `export const toolbar = css({ marginTop: 8, marginInline: 4 });`,
    "atomic-errors/physical-margin-inline.ts",
    /"margin-top: 8px".*"margin-inline: 4px".*a longhand wins over its shorthand.*reorder the declarations/su,
  );
  // The semantic model applies the more specific .dark &, the atomic model the
  // longhand, whose atom repeats its class more often.
  await assertAtomicBuildFails(
    `export const frame = css({ borderTopColor: "blue", ".dark &": { borderInline: "1px solid red" } });`,
    "atomic-errors/physical-border-inline-dark.ts",
    /"border-top-color: blue".*"border-inline: 1px solid red" under "\.dark &".*The semantic model applies "\.dark &".*a longhand wins over its shorthand/su,
  );

  // A physical shorthand that sets every side or corner contains the
  // flow-relative property in every writing mode, so the longhand wins there
  // in both models; a pseudo-class rank or an at-rule orders a pair the same
  // way in every writing mode.
  const ordered = await runWywTransform(
    `
      import { css } from "dx-styles";

      export const box = css({ padding: 0, paddingInlineStart: 8 });
      export const anchored = css({ inset: 0, insetInline: 4 });
      export const rounded = css({ borderRadius: 16, borderStartStartRadius: 4 });
      export const hovered = css({ marginInline: 4, "&:hover": { marginTop: 8 } });
      export const wide = css({ marginInline: 4, "@media (width >= 40rem)": { marginTop: 8 } });
    `,
    "atomic-physical-ordered.ts",
    { output: "atomic" },
  );
  const orderedCss = ordered.cssText ?? "";
  [
    "padding-inline-start:8px;",
    "inset-inline:4px;",
    "border-start-start-radius:4px;",
    "margin-inline:4px;",
    "margin-top:8px;",
  ].forEach((declaration) => assert.ok(orderedCss.includes(declaration), orderedCss));

  // Under :where(&) both atoms have no specificity, so nothing orders the pair;
  // a plain & next to :where(&) is more specific in both models.
  await assertAtomicBuildFails(
    `export const toolbar = css({ ":where(&)": { marginTop: 8, marginInline: 4 } });`,
    "atomic-errors/physical-margin-inline-where.ts",
    /the atomic model has no rule that orders these two declarations.*"margin-top" is physical and "margin-inline" flow-relative/su,
  );
  const outsideWhere = await runWywTransform(
    `
      import { css } from "dx-styles";

      export const toolbar = css({ marginTop: 8, ":where(&)": { marginInline: 4 } });
    `,
    "atomic-physical-where.ts",
    { output: "atomic" },
  );
  const outsideWhereCss = outsideWhere.cssText ?? "";
  ["margin-top:8px;", "margin-inline:4px;"].forEach((declaration) =>
    assert.ok(outsideWhereCss.includes(declaration), outsideWhereCss),
  );

  // The rewrites the hints name build.
  const result = await runWywTransform(
    `
      import { css } from "dx-styles";

      export const toolbar = css({ marginBlockStart: 8, marginInlineStart: 4 });
      export const toolbarPhysical = css({ marginTop: 8, marginLeft: 4 });
      export const toast = css({ position: "fixed", insetBlockStart: 0, insetInlineEnd: 0 });
      export const toastPhysical = css({ position: "fixed", top: 0, right: 0 });
      export const panel = css({ blockSize: 40, inlineSize: 200 });
      export const panelPhysical = css({ height: 40, width: 200 });
    `,
    "atomic-physical-rewrites.ts",
    { output: "atomic" },
  );
  const cssText = result.cssText ?? "";
  [
    "margin-block-start:8px;",
    "margin-inline-start:4px;",
    "inset-block-start:0;",
    "inset-inline-end:0;",
    "block-size:40px;",
    "inline-size:200px;",
    "margin-top:8px;",
    "right:0;",
    "height:40px;",
  ].forEach((declaration) => assert.ok(cssText.includes(declaration), cssText));
}

// CSS Borders 4: the first start/end of a flow-relative corner is on the block
// axis and the second on the inline axis (§3.5, §3.7), so corner-start-start-shape
// is the top-left corner in horizontal-tb ltr and another one elsewhere.
async function testAtomicFlowRelativeCornersMeetPhysicalOnes() {
  await assertAtomicBuildFails(
    `export const card = css({ borderRadius: 16, cornerStartStartShape: "bevel", cornerShape: "round" });`,
    "atomic-errors/logical-corner-shape.ts",
    /"corner-start-start-shape: bevel".*"corner-shape: round".*a longhand wins over its shorthand/su,
  );
  await assertAtomicBuildFails(
    `export const card = css({ cornerTopLeftShape: "round", cornerStartStartShape: "bevel" });`,
    "atomic-errors/physical-corner-shape.ts",
    /"corner-top-left-shape" is physical and "corner-start-start-shape" flow-relative.*"corner-start-start-shape" instead of "corner-top-left-shape", or "corner-top-left-shape" instead of "corner-start-start-shape"/su,
  );
  // The side radius shorthands (§3.6.1) set two corners each, and a physical
  // corner is nested in a flow-relative side that sets it in some writing mode.
  await assertAtomicBuildFails(
    `export const card = css({ borderTopLeftRadius: "4px", borderBlockStartRadius: "8px" });`,
    "atomic-errors/logical-side-radius.ts",
    /"border-top-left-radius: 4px".*"border-block-start-radius: 8px".*a longhand wins over its shorthand/su,
  );
  // The corner shorthands (§3.9) set the shape and the radius of their corners.
  await assertAtomicBuildFails(
    `export const card = css({ borderStartStartRadius: "8px", cornerBlockStart: "4px bevel" });`,
    "atomic-errors/logical-corner.ts",
    /"border-start-start-radius: 8px".*"corner-block-start: 4px bevel".*a longhand wins over its shorthand/su,
  );
  // The border clip of a flow-relative side (§5.2).
  await assertAtomicBuildFails(
    `export const card = css({ borderTopClip: "none", borderBlockClip: "none" });`,
    "atomic-errors/logical-border-clip.ts",
    /"border-top-clip: none".*"border-block-clip: none"/su,
  );

  const result = await runWywTransform(
    `
      import { css } from "dx-styles";

      export const logical = css({ cornerShape: "round", cornerStartStartShape: "bevel" });
      export const physical = css({ cornerShape: "round", cornerTopLeftShape: "bevel" });
      export const sides = css({ borderRadius: "16px", borderBlockStartRadius: "4px" });
    `,
    "atomic-logical-corners.ts",
    { output: "atomic" },
  );
  const cssText = result.cssText ?? "";
  ["corner-start-start-shape:bevel;", "corner-top-left-shape:bevel;", "border-block-start-radius:4px;"].forEach(
    (declaration) => assert.ok(cssText.includes(declaration), cssText),
  );
}

// CSS Borders 4: corner sets every corner-*-shape and border-*-radius longhand
// (§3.9.3), as border-radius (§3.6.2) and corner-shape (§3.8.2) together do;
// corner-top sets the two of its side (§3.9.2), as border-top-radius (§3.6.1)
// and corner-top-shape (§3.8.1) do.
async function testAtomicCornerShorthandsNest() {
  const result = await runWywTransform(
    `
      import { css } from "dx-styles";

      export const radius = css({ corner: "16px round", borderRadius: "8px" });
      export const shape = css({ corner: "16px round", cornerShape: "bevel" });
      export const side = css({ cornerTop: "8px bevel", borderTopRadius: "4px" });
      export const sideRadius = css({ borderRadius: 8, borderTopRadius: 4 });
      export const corner = css({ borderTopLeftRadius: 2 });
      export const clip = css({ borderBlockClip: "none", borderTopClip: "10px" });
    `,
    "atomic-corner-nesting.ts",
    { output: "atomic" },
  );
  const cssText = result.cssText ?? "";
  const specificity = (name: string, declaration: string) =>
    readSpecificityOf(
      cssText,
      readExportedClassName(result.code, name),
      declaration,
    );

  assert.equal(specificity("radius", "corner:16px round;"), 1);
  assert.equal(specificity("radius", "border-radius:8px;"), 2);
  assert.equal(specificity("shape", "corner-shape:bevel;"), 2);
  assert.equal(specificity("side", "corner-top:8px bevel;"), 2);
  assert.equal(specificity("side", "border-top-radius:4px;"), 3);
  assert.equal(specificity("sideRadius", "border-top-radius:4px;"), 3);
  assert.equal(specificity("corner", "border-top-left-radius:2px;"), 4);
  assert.ok(
    specificity("clip", "border-top-clip:10px;") >
      specificity("clip", "border-block-clip:none;"),
  );

  await assertAtomicBuildFails(
    `export const card = css({ borderRadius: "8px", corner: "16px round" });`,
    "atomic-errors/corner-after-radius.ts",
    /"border-radius: 8px".*"corner: 16px round".*a longhand wins over its shorthand.*reorder the declarations/su,
  );
  // Neither sets all the other sets: border-radius sets no shape, corner-top
  // only two corners.
  await assertAtomicBuildFails(
    `export const card = css({ borderRadius: 8, cornerTop: "4px bevel" });`,
    "atomic-errors/radius-and-corner-side.ts",
    /the atomic model has no rule that orders these two declarations.*"border-radius" and "corner-top" have no order rule/su,
  );
  // A physical side is nested in a flow-relative shorthand that sets it in some
  // writing mode.
  await assertAtomicBuildFails(
    `export const card = css({ borderTopClip: "10px", borderBlockClip: "none" });`,
    "atomic-errors/clip-side-first.ts",
    /"border-top-clip: 10px".*"border-block-clip: none".*a longhand wins over its shorthand.*reorder the declarations/su,
  );
}

async function testAtomicAllowedOrders() {
  const result = await runWywTransform(
    `
      import { css } from "dx-styles";

      const a = css({ color: "red", margin: 0 });
      const b = css({ color: "blue" });
      export const composed = css(a, b);
      export const shorthandFirst = css({ padding: 0, paddingTop: 4 });
      export const states = css({
        "&:hover": { color: "blue" },
        "&:focus": { color: "teal" },
        "&:active": { color: "navy" },
        "&:disabled": { color: "gray" },
      });
      export const guarded = css({
        "&:hover:not(:disabled)": { color: "blue" },
        "&:active:not(:disabled)": { color: "navy" },
        "&:disabled": { color: "gray" },
      });
      export const attributes = css({
        '&[data-state="open"]': { color: "green" },
        '&[data-state="closed"]': { color: "red" },
      });
      export const negation = css({
        "&:checked": { color: "green" },
        "&:not(:checked)": { color: "red" },
      });
      export const negatedList = css({
        "&:checked": { color: "green" },
        "&:not(:is(:checked, :indeterminate))": { color: "red" },
      });
      export const tags = css({
        "button&": { color: "green" },
        "a&": { color: "red" },
      });
      export const ranges = css({
        "@media (width < 40rem)": { color: "green" },
        "@media (width >= 40rem)": { color: "red" },
      });
      export const sameValue = css({
        "&:focus": { color: "red" },
        "&:focus-visible": { color: "red" },
      });
      export const steps = css({
        "@media (40rem <= width < 64rem)": { gap: 8 },
        "@media (width >= 64rem)": { gap: 16 },
      });
      export const resets = css({
        border: "1px solid red",
        borderImage: "url(/a.png) 30",
        font: "16px serif",
        fontKerning: "none",
      });
      export const logicalAxes = css({ paddingInline: 8, paddingBlock: 4 });
      export const logicalSides = css({ marginInlineStart: 8, marginInlineEnd: 4 });
      export const logicalSizes = css({ inlineSize: 8, blockSize: 4 });
      export const logicalCorners = css({ borderStartStartRadius: 2, borderEndEndRadius: 4 });
      export const allKeepsVariables = css({
        "--accent": "red",
        all: "initial",
        direction: "rtl",
        unicodeBidi: "isolate",
      });
      export const attributeCase = css({
        '&[data-state="open"]': { color: "green" },
        '&[data-state="OPEN"]': { color: "red" },
      });
      export const gapThenGrid = css({ rowGap: 8, grid: "auto / 1fr" });
      export const gridThenGap = css({ grid: "auto / 1fr", rowGap: 8 });
      export const markers = css({ marker: "none", markerStart: "url(#arrow)" });
      export const hostWins = css({
        ":host(.a.b.c.d.e.f.g.h.i) &": { color: "red" },
        "&:hover": { color: "blue" },
      });
      export const hostLoses = css({ ":host &": { color: "red" }, "&:hover": { color: "blue" } });
      export const slottedLoses = css({
        "&::slotted(.a)": { color: "red" },
        "&:hover::slotted(*)": { color: "blue" },
      });
    `,
    "atomic-allowed.ts",
    { output: "atomic" },
  );
  const cssText = result.cssText ?? "";
  const composed = readAtoms(readExportedClassName(result.code, "composed"));

  assert.equal(composed.length, 2);
  assert.ok(composed.some((atom) => readRulesOf(cssText, atom).some((rule) => rule.includes("color:blue;"))));
  assert.equal(readAtoms(readExportedClassName(result.code, "shorthandFirst")).length, 2);
  // A reset-only sub-property after its shorthand wins by the longhand rule.
  const resets = readExportedClassName(result.code, "resets");
  const resetSpecificity = (declaration: string) =>
    readSpecificityOf(cssText, resets, declaration);
  assert.ok(
    resetSpecificity("border-image:url(/a.png) 30;") > resetSpecificity("border:1px solid red;"),
  );
  assert.ok(resetSpecificity("font-kerning:none;") > resetSpecificity("font:16px serif;"));
  assert.equal(readAtoms(readExportedClassName(result.code, "allKeepsVariables")).length, 4);
  const markers = readExportedClassName(result.code, "markers");
  assert.ok(
    readSpecificityOf(cssText, markers, "marker-start:url(#arrow);") >
      readSpecificityOf(cssText, markers, "marker:none;"),
  );

  await assertAtomicBuildFails(
    `export const touching = css({
      "@media (max-width: 40rem)": { color: "green" },
      "@media (min-width: 40rem)": { color: "red" },
    });`,
    "atomic-errors/touching-ranges.ts",
    /overlapping @media/u,
  );
}

async function testAtomicSelectorsReadClassesAsTokens() {
  // The class of the style is "fixed": the same text inside a string or an
  // escaped identifier is not that class.
  const result = await runWywTransform(
    `
      import { css } from "dx-styles";

      export const labelled = css({
        '&[data-label=".fixed"]': { color: "red" },
        '&:not([title=".fixed"])': { backgroundColor: "blue" },
        ".fixed\\\\:x &": { borderColor: "green" },
        '&:is([data-x="a,b"]):not([title=")"])': { outlineColor: "red" },
      });
    `,
    "atomic-class-tokens.ts",
    { classNameSlug: "fixed", minifyClassNames: true, output: "atomic" },
  );
  const cssText = result.cssText ?? "";
  const labelled = readExportedClassName(result.code, "labelled");
  const selectorOf = (declaration: string) =>
    readSelectorOf(cssText, readAtomFor(cssText, labelled, declaration));

  assert.deepEqual(labelled.split(" "), readAtoms(labelled));
  assert.match(selectorOf("color:red;"), /^(?:\.dx-[\w-]+)+\[data-label="\.fixed"\]$/u);
  assert.match(selectorOf("background-color:blue;"), /^(?:\.dx-[\w-]+)+:not\(\[title="\.fixed"\]\)$/u);
  assert.match(selectorOf("border-color:green;"), /^\.fixed\\:x (?:\.dx-[\w-]+)+$/u);
  assert.match(
    selectorOf("outline-color:red;"),
    /^(?:\.dx-[\w-]+)+:is\(\[data-x="a,b"\]\):not\(\[title="\)"\]\)$/u,
  );
}

async function testAtomicFallbackArrayIsOneAtom() {
  const result = await runWywTransform(
    `
      import { css } from "dx-styles";
      export const sized = css({ width: ["100px", "50vw"] });
    `,
    "atomic-fallbacks.ts",
    { output: "atomic" },
  );
  const sized = readExportedClassName(result.code, "sized");

  assert.equal(readAtoms(sized).length, 1, sized);
  assert.deepEqual(readRulesOf(result.cssText ?? "", readAtoms(sized)[0]), [
    `.${readAtoms(sized)[0]}{width:100px;width:50vw;}`,
  ]);

  // In this order both models apply the important value of :active, or of
  // :hover when only one of them matches: the build goes through.
  const ordered = await runWywTransform(
    `
      import { css } from "dx-styles";
      export const sized = css({
        "&:hover": { width: ["10px", "20px !important"] },
        "&:active": { width: ["10px !important", "20px"] },
      });
    `,
    "atomic-fallbacks-important.ts",
    { output: "atomic" },
  );
  assert.equal(readAtoms(readExportedClassName(ordered.code, "sized")).length, 2);
}

async function testAtomicRelativeUrlsDependOnTheBuildRoot() {
  const source = `
    import { css } from "dx-styles";
    export const image = css({ backgroundImage: "url(./a.png)" });
  `;
  const atomFor = async (root: string) => {
    const result = await runWywTransform(source, `${root}/src/styles.ts`, {
      output: "atomic",
      root,
    });
    return readAtoms(readExportedClassName(result.code, "image"))[0];
  };
  const fixtures = join(process.cwd(), "src/__tests__/fixtures/atomic-roots");

  assert.notEqual(await atomFor(join(fixtures, "a")), await atomFor(join(fixtures, "b")));
}

async function testAtomicVendorPrefixesMatchTheSemanticModel() {
  const source = `
    import { css } from "dx-styles";
    export const cell = css({ gridRow: "2 / 4", gridColumnStart: 1 });
  `;
  const semantic = await runWywTransform(source, "atomic-prefixes.ts");
  const atomic = await runWywTransform(source, "atomic-prefixes.ts", { output: "atomic" });
  const declarations = (cssText: string) =>
    Array.from(cssText.matchAll(/[\w-]+:[^;{}]+;/gu), ([declaration]) => declaration).sort();
  assert.deepEqual(declarations(atomic.cssText ?? ""), declarations(semantic.cssText ?? ""));

  // Stylis prefixes grid-row-start and grid-row-end by each other when they
  // share a rule (stylis@4.4.0:src/Prefixer.js), which an atom alone does not
  // do; the pair builds, and only the -ms-grid-row-span that IE reads differs.
  const pair = `
    import { css } from "dx-styles";
    export const cell = css({ gridRowStart: 2, gridRowEnd: 4 });
  `;
  const semanticPair = await runWywTransform(pair, "atomic-grid-pair.ts");
  const atomicPair = await runWywTransform(pair, "atomic-grid-pair.ts", { output: "atomic" });
  assert.deepEqual(declarations(semanticPair.cssText ?? ""), [
    "-ms-grid-row-span:2;",
    "-ms-grid-row:2;",
    "grid-row-end:4;",
    "grid-row-start:2;",
  ]);
  assert.deepEqual(declarations(atomicPair.cssText ?? ""), [
    "-ms-grid-row-span:4;",
    "-ms-grid-row:2;",
    "grid-row-end:4;",
    "grid-row-start:2;",
  ]);
  const unprefixed = await runWywTransform(pair, "atomic-grid-pair.ts", {
    output: "atomic",
    prefixer: false,
  });
  assert.deepEqual(declarations(unprefixed.cssText ?? ""), ["grid-row-end:4;", "grid-row-start:2;"]);

  // The prefixer turns user-select into -webkit-user-select too.
  for (const style of [
    `{ WebkitUserSelect: "text", userSelect: "none" }`,
    `{ userSelect: "none", WebkitUserSelect: "text" }`,
  ]) {
    await assertAtomicBuildFails(
      `export const text = css(${style});`,
      "atomic-errors/prefixed-overlap.ts",
      /"-webkit-user-select" and "user-select" have no order rule|"user-select" and "-webkit-user-select" have no order rule/su,
    );
  }
}

// Each shorthand and the properties it sets or resets, by its specification;
// the flow-relative ones meet the physical ones in some writing mode.
const SHORTHAND_FAMILIES = [
  "animation: animation-name animation-duration animation-timing-function animation-delay animation-iteration-count animation-direction animation-fill-mode animation-play-state animation-timeline animation-composition animation-range",
  "animation-range: animation-range-start animation-range-end",
  "background: background-image background-position background-size background-repeat background-origin background-clip background-attachment background-color",
  "background-position: background-position-x background-position-y",
  "border: border-width border-style border-color border-image",
  "border-image: border-image-source border-image-slice border-image-width border-image-outset border-image-repeat",
  "border-radius: border-top-left-radius border-top-right-radius border-bottom-right-radius border-bottom-left-radius border-start-start-radius border-start-end-radius border-end-start-radius border-end-end-radius",
  "caret: caret-color caret-animation caret-shape",
  "column-rule: column-rule-width column-rule-style column-rule-color",
  "columns: column-width column-count column-height",
  "contain-intrinsic-size: contain-intrinsic-width contain-intrinsic-height contain-intrinsic-block-size contain-intrinsic-inline-size",
  "container: container-name container-type",
  "corner-shape: corner-top-shape corner-bottom-shape corner-start-start-shape corner-start-end-shape corner-end-start-shape corner-end-end-shape",
  // CSS Borders 4: the side shorthands of the radius and the shape (§3.6.1,
  // §3.8.1), the corner shorthands (§3.9), the border clip (§5.2) and the
  // box-shadow longhands (§6).
  ...Object.entries({
    top: "top-left top-right",
    right: "top-right bottom-right",
    bottom: "bottom-left bottom-right",
    left: "top-left bottom-left",
    "block-start": "start-start start-end",
    "block-end": "end-start end-end",
    "inline-start": "start-start end-start",
    "inline-end": "start-end end-end",
  }).flatMap(([side, corners]) => [
    `border-${side}-radius: ${corners.replace(/\S+/gu, "border-$&-radius")}`,
    `corner-${side}-shape: ${corners.replace(/\S+/gu, "corner-$&-shape")}`,
    `corner-${side}: corner-${side}-shape border-${side}-radius`,
  ]),
  ..."top-left top-right bottom-right bottom-left start-start start-end end-start end-end"
    .split(" ")
    .map((corner) => `corner-${corner}: corner-${corner}-shape border-${corner}-radius`),
  "corner: corner-shape border-radius",
  "border-clip: border-top-clip border-right-clip border-bottom-clip border-left-clip border-block-clip border-inline-clip",
  "border-block-clip: border-block-start-clip border-block-end-clip",
  "border-inline-clip: border-inline-start-clip border-inline-end-clip",
  "box-shadow: box-shadow-offset box-shadow-blur box-shadow-spread box-shadow-color box-shadow-position",
  "flex: flex-grow flex-shrink flex-basis",
  "flex-flow: flex-direction flex-wrap",
  "font: font-style font-variant font-weight font-width font-size line-height font-family font-feature-settings font-kerning font-language-override font-optical-sizing font-size-adjust font-variation-settings",
  "font-synthesis: font-synthesis-weight font-synthesis-style font-synthesis-small-caps font-synthesis-position",
  "font-variant: font-variant-alternates font-variant-caps font-variant-east-asian font-variant-emoji font-variant-ligatures font-variant-numeric font-variant-position",
  "gap: row-gap column-gap",
  "grid: grid-template-rows grid-template-columns grid-template-areas grid-auto-rows grid-auto-columns grid-auto-flow",
  "grid-area: grid-row grid-column",
  "grid-column: grid-column-start grid-column-end",
  "grid-row: grid-row-start grid-row-end",
  "grid-template: grid-template-rows grid-template-columns grid-template-areas",
  "line-clamp: max-lines block-ellipsis continue",
  "list-style: list-style-image list-style-position list-style-type",
  "marker: marker-start marker-mid marker-end",
  "mask: mask-image mask-mode mask-repeat mask-position mask-clip mask-origin mask-size mask-composite mask-border",
  "mask-border: mask-border-source mask-border-slice mask-border-width mask-border-outset mask-border-repeat mask-border-mode",
  "offset: offset-position offset-path offset-distance offset-anchor offset-rotate",
  "outline: outline-width outline-style outline-color",
  "overflow: overflow-x overflow-y overflow-block overflow-inline",
  "overscroll-behavior: overscroll-behavior-x overscroll-behavior-y overscroll-behavior-block overscroll-behavior-inline",
  "place-content: align-content justify-content",
  "place-items: align-items justify-items",
  "place-self: align-self justify-self",
  "position-try: position-try-order position-try-fallbacks",
  "scroll-timeline: scroll-timeline-name scroll-timeline-axis",
  "text-align: text-align-all text-align-last",
  "text-box: text-box-trim text-box-edge",
  "text-decoration: text-decoration-line text-decoration-style text-decoration-color text-decoration-thickness",
  "text-emphasis: text-emphasis-style text-emphasis-color",
  "text-wrap: text-wrap-mode text-wrap-style",
  "transition: transition-property transition-duration transition-timing-function transition-delay transition-behavior",
  "vertical-align: alignment-baseline baseline-source baseline-shift",
  "view-timeline: view-timeline-name view-timeline-axis view-timeline-inset",
  "white-space: white-space-collapse text-wrap-mode white-space-trim",
  ...["margin", "padding", "scroll-margin", "scroll-padding", "inset"].flatMap((box) => {
    const side = box === "inset" ? "" : `${box}-`;
    return [
      `${box}: ${side}top ${side}right ${side}bottom ${side}left ${box}-block ${box}-inline`,
      `${box}-block: ${box}-block-start ${box}-block-end`,
      `${box}-inline: ${box}-inline-start ${box}-inline-end`,
    ];
  }),
  ...["width", "style", "color"].flatMap((part) => [
    `border-${part}: border-top-${part} border-right-${part} border-bottom-${part} border-left-${part} border-block-${part} border-inline-${part}`,
    `border-block-${part}: border-block-start-${part} border-block-end-${part}`,
    `border-inline-${part}: border-inline-start-${part} border-inline-end-${part}`,
  ]),
  ...["top", "right", "bottom", "left", "block", "inline", "block-start", "block-end", "inline-start", "inline-end"].map(
    (side) => `border-${side}: border-${side}-width border-${side}-style border-${side}-color`,
  ),
].map((line) => line.split(/:? /u));

async function testAtomicShorthandFamilies() {
  const members = new Map(SHORTHAND_FAMILIES.map(([shorthand, ...rest]) => [shorthand, rest]));
  const longhandsOf = (property: string): string[] =>
    members.get(property)?.flatMap(longhandsOf) ?? [property];
  const build = (name: string, declarations: readonly (readonly [string, string])[]) =>
    runWywTransform(
      `import { css } from "dx-styles";\nexport const s = css(${JSON.stringify(Object.fromEntries(declarations))});`,
      `atomic-families/${name}.ts`,
      { output: "atomic" },
    );
  const isFlowRelative = (property: string) =>
    /\b(?:block|inline)\b|-(?:start|end)-(?:start|end)-/u.test(property);
  // A flow-relative property meets the physical ones of its box in some writing mode.
  const boxOf = (property: string) =>
    property.replace(/\b(?:top|right|bottom|left|block|inline|start|end|x|y|width|height)\b|-/gu, "") ||
    "inset";
  // Physical longhands that never meet one another (and no -end next to its -start).
  const independent = [...new Set([...members.keys()].flatMap(longhandsOf))].filter(
    (longhand) => !isFlowRelative(longhand) && !/^grid-(?:row|column)-end$/u.test(longhand),
  );

  for (const [shorthand] of members) {
    const family = new Set(longhandsOf(shorthand));
    // A longhand before its shorthand: the semantic model applies the shorthand.
    for (const longhand of family) {
      await assert.rejects(
        build(shorthand, [[longhand, "a"], [shorthand, "b"]]),
        /a longhand wins over its shorthand|have no order rule/u,
        `${longhand} before ${shorthand}`,
      );
    }
    // Properties outside the family never meet the shorthand.
    const boxes = new Set([...family].filter(isFlowRelative).map(boxOf));
    const outside = independent.filter(
      (property) => !family.has(property) && !boxes.has(boxOf(property)),
    );
    await build(shorthand, [...outside.map((property) => [property, "a"] as const), [shorthand, "b"]]);
  }
}

/** Imports a transformed module, resolving `dx-styles` to this package as a consumer does. */
async function importTransformedModule(code: string, name: string): Promise<unknown> {
  const tempRootBase = join(process.cwd(), ".tmp", "dx-styles-atomic-tests");
  await mkdir(tempRootBase, { recursive: true });
  const moduleRoot = await mkdtemp(join(tempRootBase, `${name}-`));

  try {
    const modulePath = join(moduleRoot, `${name}.js`);
    await writeFile(modulePath, code);
    return await import(pathToFileURL(modulePath).href);
  } finally {
    await rm(moduleRoot, { force: true, recursive: true });
  }
}

interface AtomicRecipesModule {
  readonly button: (selection?: Record<string, string>) => string;
  readonly card: (selection?: Record<string, string>) => Record<"root" | "title", string>;
}

function isAtomicRecipesModule(value: unknown): value is AtomicRecipesModule {
  return isRecord(value) && typeof value.button === "function" && typeof value.card === "function";
}

function readAtomDeclarations(cssText: string, className: string): string[] {
  return readAtoms(className)
    .map((atom) => {
      const [rule] = readRulesOf(cssText, atom);
      assert.ok(rule, `no rule for ${atom}`);
      return rule.slice(rule.indexOf("{") + 1, -1).replace(/-webkit-[^;]+;/gu, "");
    })
    .sort();
}

async function testAtomicRecipesKeepTheLastAtomPerKey() {
  const result = await runWywTransform(
    `
      import { recipe, slotRecipe } from "dx-styles";

      export const button = recipe({
        base: { color: "black", padding: 4 },
        variants: {
          tone: { accent: { color: "blue" }, muted: {} },
          size: { lg: { padding: 8 } },
        },
        compoundVariants: [{ tone: "accent", size: "lg", css: { color: "navy" } }],
        defaultVariants: { tone: "muted" },
      });

      export const card = slotRecipe({
        slots: ["root", "title"],
        base: { root: { margin: 0 }, title: { color: "black" } },
        variants: {
          tone: { accent: { title: { color: "blue" } } },
          size: { lg: { root: { padding: 8 } } },
        },
        compoundVariants: [{ tone: "accent", size: "lg", css: { title: { color: "navy" } } }],
      });
    `,
    "atomic-recipes.ts",
    { output: "atomic" },
  );
  const cssText = result.cssText ?? "";
  const moduleNamespace = await importTransformedModule(result.code, "atomic-recipes");
  assert.ok(isAtomicRecipesModule(moduleNamespace));
  const { button, card } = moduleNamespace;

  assert.deepEqual(readAtomDeclarations(cssText, button()), ["color:black;", "padding:4px;"]);
  assert.deepEqual(readAtomDeclarations(cssText, button({ tone: "accent" })), [
    "color:blue;",
    "padding:4px;",
  ]);
  assert.deepEqual(readAtomDeclarations(cssText, button({ tone: "accent", size: "lg" })), [
    "color:navy;",
    "padding:8px;",
  ]);

  assert.deepEqual(readAtomDeclarations(cssText, card().title), ["color:black;"]);
  assert.deepEqual(readAtomDeclarations(cssText, card({ tone: "accent" }).title), ["color:blue;"]);
  assert.deepEqual(readAtomDeclarations(cssText, card({ tone: "accent" }).root), ["margin:0;"]);
  const compound = card({ tone: "accent", size: "lg" });
  assert.deepEqual(readAtomDeclarations(cssText, compound.title), ["color:navy;"]);
  assert.deepEqual(readAtomDeclarations(cssText, compound.root), ["margin:0;", "padding:8px;"]);
}

async function testAtomicStyleHandlesComposeByKey() {
  const tempRootBase = join(process.cwd(), ".tmp", "dx-styles-atomic-tests");
  await mkdir(tempRootBase, { recursive: true });
  const fixtureRoot = await mkdtemp(join(tempRootBase, "handles-"));

  try {
    // A recipe built in the atomic model, as a library ships it.
    const library = await runWywTransform(
      `
        import { recipe } from "dx-styles";

        export const button = recipe({
          base: { color: "black", padding: 4 },
          variants: { tone: { accent: { color: "blue" } } },
        });

        export const inset = recipe({ base: { paddingTop: 4 } });
        export const flat = recipe({ base: { padding: 0 } });
      `,
      join(fixtureRoot, "button.ts"),
      { output: "atomic" },
    );
    await writeFile(join(fixtureRoot, "button.js"), library.code);

    const result = await runWywTransform(
      `
        import { createRecipeStyleHandles, css } from "dx-styles";
        import { button } from "./button.js";

        const handles = createRecipeStyleHandles(button);

        export const wrapper = css(handles.root, { color: "red", margin: 0 });
      `,
      join(fixtureRoot, "wrapper.ts"),
      { output: "atomic" },
    );
    const cssText = `${library.cssText ?? ""}${result.cssText ?? ""}`;
    const wrapper = readExportedClassName(result.code, "wrapper");

    assert.deepEqual(readAtomDeclarations(cssText, wrapper), [
      "color:red;",
      "margin:0;",
      "padding:4px;",
    ]);

    // A handle given again after another one of the same key wins, as in cx.
    const tones = await runWywTransform(
      `
        import { css } from "dx-styles";

        export const red = css({ color: "red" });
        export const blue = css({ color: "blue" });
      `,
      join(fixtureRoot, "tones.ts"),
      { output: "atomic" },
    );
    await writeFile(join(fixtureRoot, "tones.js"), tones.code);
    const repeated = await runWywTransform(
      `
        import { createStyleHandle, css } from "dx-styles";
        import { blue, red } from "./tones.js";

        const redHandle = createStyleHandle(red);
        const blueHandle = createStyleHandle(blue);

        export const lastRed = css(redHandle, blueHandle, redHandle);
        export const lastBlue = css(blueHandle, redHandle, blueHandle);
      `,
      join(fixtureRoot, "repeated.ts"),
      { output: "atomic" },
    );
    const tonesCss = `${tones.cssText ?? ""}${repeated.cssText ?? ""}`;
    assert.deepEqual(
      readAtomDeclarations(tonesCss, readExportedClassName(repeated.code, "lastRed")),
      ["color:red;"],
    );
    assert.deepEqual(
      readAtomDeclarations(tonesCss, readExportedClassName(repeated.code, "lastBlue")),
      ["color:blue;"],
    );

    // Two known handles are checked against each other.
    await assert.rejects(
      runWywTransform(
        `
          import { createRecipeStyleHandles, css } from "dx-styles";
          import { flat, inset } from "./button.js";

          export const both = css(
            createRecipeStyleHandles(inset).root,
            createRecipeStyleHandles(flat).root,
          );
        `,
        join(fixtureRoot, "both.ts"),
        { output: "atomic" },
      ),
      /style handle #1 of css\(\) "both" sets "padding-top: 4px".*style handle #2 of css\(\) "both" sets "padding: 0".*a longhand wins over its shorthand/su,
    );
  } finally {
    await rm(fixtureRoot, { force: true, recursive: true });
  }
}

async function testAtomicOrderCheckTellsRelativeUrlsOfModulesApart() {
  const tempRootBase = join(process.cwd(), ".tmp", "dx-styles-atomic-tests");
  await mkdir(tempRootBase, { recursive: true });
  const fixtureRoot = await mkdtemp(join(tempRootBase, "relative-urls-"));
  const transform = (source: string, file: string) =>
    runWywTransform(`import { createStyleHandle, css } from "dx-styles";\n${source}`, file, {
      output: "atomic",
    });
  const writeStyles = async (directory: string, source: string) => {
    await mkdir(join(fixtureRoot, directory));
    const result = await transform(source, join(fixtureRoot, directory, "styles.ts"));
    await writeFile(join(fixtureRoot, directory, "styles.js"), result.code);
  };
  const compose = (first: string, second: string) =>
    transform(
      `import { pressed, pressedFallback, pressedRoot } from "./a/styles.js";
      import { hovered, hoveredRoot } from "./b/styles.js";
      export const both = css(createStyleHandle(${first}), createStyleHandle(${second}));`,
      join(fixtureRoot, "composed.ts"),
    );

  try {
    // One text of a relative url() in two directories names two images.
    await writeStyles(
      "a",
      `export const pressed = css({ "&:active": { backgroundImage: "url(./a.png)" } });
      export const pressedFallback = css({
        "&:active": { backgroundImage: ["url(./a.png)", "none !important"] },
      });
      export const pressedRoot = css({ "&:active": { backgroundImage: "url(/a.png)" } });`,
    );
    await writeStyles(
      "b",
      `export const hovered = css({ "&:hover": { backgroundImage: "url(./a.png)" } });
      export const hoveredRoot = css({ "&:hover": { backgroundImage: "url(/a.png)" } });`,
    );
    const contradiction =
      /sets "background-image: url\(\.\/a\.png\)".*sets "background-image: url\(\.\/a\.png\)".*The semantic model applies "&:hover"/su;

    // On an element that is hovered and pressed the semantic model takes the
    // later image, the atomic model the one of :active.
    await assert.rejects(compose("pressed", "hovered"), contradiction);
    // So for one value of a fallback array, whose other value is !important
    // and wins in both models.
    await assert.rejects(compose("pressedFallback", "hovered"), contradiction);
    // A root-relative url() names one image in every module: either wins.
    await compose("pressedRoot", "hoveredRoot");
  } finally {
    await rm(fixtureRoot, { force: true, recursive: true });
  }
}

async function testAtomicStyleLabel() {
  const source = `
    import { css } from "dx-styles";

    export const plain = css({ color: "red" });
    export const sibling = css({ "& + &": { marginTop: 4 } });
  `;
  const readable = await runWywTransform(source, "atomic-label.ts", { output: "atomic" });
  const minified = await runWywTransform(source, "atomic-label.ts", {
    minifyClassNames: true,
    output: "atomic",
  });
  const readablePlain = readExportedClassName(readable.code, "plain").split(" ");
  const minifiedPlain = readExportedClassName(minified.code, "plain").split(" ");

  // The label is the class the style gets in the semantic model, with no rule.
  const semantic = await runWywTransform(source, "atomic-label.ts");
  const semanticPlain = readExportedClassName(semantic.code, "plain");
  assert.deepEqual(readablePlain.filter((token) => !ATOM_SHAPE.test(token)), [semanticPlain]);
  assert.equal(readRulesOf(readable.cssText ?? "", semanticPlain).length, 0);
  assert.deepEqual(minifiedPlain.filter((token) => !ATOM_SHAPE.test(token)), []);
  assert.equal(minifiedPlain.length, 1);

  // `& + &` references the class of the style, so it stays in either build.
  for (const result of [readable, minified]) {
    const sibling = readExportedClassName(result.code, "sibling").split(" ");
    const styleClass = sibling.find((token) => !ATOM_SHAPE.test(token));
    assert.ok(styleClass, sibling.join(" "));
    assert.match(result.cssText ?? "", new RegExp(`\\.${styleClass}\\+\\.dx-`, "u"));
  }
}

async function testAtomicInlineKeyframesMatchTheSemanticModel() {
  const source = `
    import { css } from "dx-styles";

    export const spinner = css({
      animation: "spin 1s linear infinite",
      "@keyframes spin": {
        from: { transform: "rotate(0deg)" },
        to: { transform: "rotate(360deg)" },
      },
    });
  `;
  const semantic = await runWywTransform(source, "atomic-keyframes.ts");
  const atomic = await runWywTransform(source, "atomic-keyframes.ts", { output: "atomic" });
  const semanticClass = readExportedClassName(semantic.code, "spinner");
  const keyframes = `@keyframes spin-${semanticClass}{`;

  assert.ok((semantic.cssText ?? "").includes(keyframes), semantic.cssText);
  assert.ok((atomic.cssText ?? "").includes(keyframes), atomic.cssText);
  assert.ok(
    (atomic.cssText ?? "").includes(`animation:spin-${semanticClass} 1s linear infinite;`),
    atomic.cssText,
  );
}

async function testAtomicKeyframesKeepTheirConditions() {
  const source = `
    import { css } from "dx-styles";

    export const wave = css({
      animation: "wave 1s infinite",
      "@media (width > 40rem)": {
        "@keyframes :global(wave)": { from: { opacity: 0 }, to: { opacity: 1 } },
      },
    });
    export const pulse = css({
      animation: "pulse 1s infinite",
      "@supports (opacity: 0)": {
        "@keyframes pulse": { from: { opacity: 0 }, to: { opacity: 1 } },
      },
    });
  `;
  const semantic = await runWywTransform(source, "atomic-keyframes-conditions.ts");
  const atomic = await runWywTransform(source, "atomic-keyframes-conditions.ts", {
    output: "atomic",
  });
  const semanticCss = semantic.cssText ?? "";
  const atomicCss = atomic.cssText ?? "";
  const media = "@media (width > 40rem){@-webkit-keyframes wave{";

  assert.ok(semanticCss.includes(media), semanticCss);
  assert.ok(atomicCss.includes(media), atomicCss);
  assert.equal(atomicCss.match(/@keyframes wave\{/gu)?.length, 1, atomicCss);

  const pulseClass = readExportedClassName(semantic.code, "pulse");
  const supports = `@supports (opacity: 0){@-webkit-keyframes pulse-${pulseClass}{`;
  assert.ok(semanticCss.includes(supports), semanticCss);
  assert.ok(atomicCss.includes(supports), atomicCss);
  assert.ok(
    atomicCss.includes(`animation:pulse-${pulseClass} 1s infinite;`) ===
      semanticCss.includes(`animation:pulse-${pulseClass} 1s infinite;`),
    `${semanticCss}\n${atomicCss}`,
  );
}

async function testAtomicGlobalAnimationSharesTheKeyOfAnimation() {
  const result = await runWywTransform(
    `
      import { css } from "dx-styles";

      export const spinning = css({ animation: ":global(spin) 1s" });
      export const still = css({ animation: "none" });
    `,
    "atomic-global-animation.ts",
    { output: "atomic" },
  );
  const cssText = result.cssText ?? "";
  const spinning = readExportedClassName(result.code, "spinning");
  const still = readExportedClassName(result.code, "still");

  assert.deepEqual(readAtomDeclarations(cssText, spinning), ["animation:spin 1s;"]);
  assert.deepEqual(readAtomDeclarations(cssText, cx(spinning, still)), ["animation:none;"]);
  assert.deepEqual(readAtomDeclarations(cssText, cx(still, spinning)), ["animation:spin 1s;"]);
}

async function testAtomicExplainListsAtoms() {
  const result = await runWywTransform(
    `
      import { css, recipe } from "dx-styles";

      export const first = css({ color: "red", padding: 4 });
      export const second = css({ color: "red" });
      export const button = recipe({ base: { color: "red" }, variants: { tone: { accent: { color: "blue" } } } });
    `,
    "atomic-explain.ts",
    { output: "atomic", outputMetadata: true },
  );
  const { metadata } = result;
  if (metadata == null) {
    assert.equal(supportsWywOutputMetadata(), false);
    return;
  }

  const first = readExportedClassName(result.code, "first");
  const [label] = first.split(" ");
  const colorAtom = readAtomFor(result.cssText ?? "", first, "color:red;");
  const firstExplain = findDxStylesExplainPayload(
    expectPresent(
      metadata.processors.find((processor) => processor.displayName === "first"),
      "first processor metadata is missing",
    ).artifacts,
  );
  const [firstEntry] = firstExplain?.entries ?? [];
  assert.equal(firstEntry?.kind, "css");
  assert.deepEqual(firstEntry.atoms, readAtoms(first));

  const manifest = createDxStylesExplainManifest(metadata, { source: "atomic-explain.ts" });
  const byLabel = formatDxStylesExplainReport(manifest, [label]);
  assert.match(byLabel, /symbol: first/u);
  assert.ok(byLabel.includes(`atoms: ${readAtoms(first).join(" ")}`), byLabel);

  const byAtom = formatDxStylesExplainReport(manifest, [colorAtom]);
  assert.match(byAtom, /symbol: first/u);
  assert.match(byAtom, /symbol: second/u);
  assert.match(byAtom, /symbol: button/u);
}

async function testAtomicExplainFindsAtomsOfStyleHandles() {
  const tempRootBase = join(process.cwd(), ".tmp", "dx-styles-atomic-tests");
  await mkdir(tempRootBase, { recursive: true });
  const fixtureRoot = await mkdtemp(join(tempRootBase, "explain-handles-"));

  try {
    const library = await runWywTransform(
      `
        import { css } from "dx-styles";
        export const red = css({ color: "red" });
      `,
      join(fixtureRoot, "red.ts"),
      { output: "atomic" },
    );
    await writeFile(join(fixtureRoot, "red.js"), library.code);
    const [redAtom] = readAtoms(readExportedClassName(library.code, "red"));

    const result = await runWywTransform(
      `
        import { createStyleHandle, css, recipe, slotRecipe } from "dx-styles";
        import { red } from "./red.js";

        const redHandle = createStyleHandle(red);

        export const padded = css(redHandle, { padding: 4 });
        export const button = recipe({ base: redHandle, variants: { size: { s: { padding: 2 } } } });
        export const card = slotRecipe({
          base: { body: { margin: 0 }, root: redHandle },
          slots: ["root", "body"],
        });
      `,
      join(fixtureRoot, "padded.ts"),
      { output: "atomic", outputMetadata: true },
    );
    const { metadata } = result;
    if (metadata == null) {
      assert.equal(supportsWywOutputMetadata(), false);
      return;
    }

    const padded = readExportedClassName(result.code, "padded");
    assert.ok(readAtoms(padded).includes(redAtom), padded);

    const manifest = createDxStylesExplainManifest(metadata, { source: "padded.ts" });
    const byAtom = formatDxStylesExplainReport(manifest, [redAtom]);
    assert.match(byAtom, /symbol: padded/u);
    assert.match(byAtom, /symbol: button/u);
    assert.match(byAtom, /symbol: card/u);
  } finally {
    await rm(fixtureRoot, { force: true, recursive: true });
  }
}

async function testAtomShapedClassNameSlugFails() {
  const source = `
    import { css } from "dx-styles";
    export const abcdefgh = css({ color: "red" });
  `;
  const atomShapedSlugs = [() => "dx-ab_12345678", "dx-a0_[title]"] as const;

  for (const output of ["semantic", "atomic"] as const) {
    for (const classNameSlug of atomShapedSlugs) {
      await assert.rejects(
        runWywTransform(source, "atomic-slug.ts", { classNameSlug, output }),
        /the WyW option classNameSlug produced the class name "dx-(?:ab_12345678|a0_abcdefgh)".*remove the "dx-" prefix or the "_" from classNameSlug/su,
      );
    }
  }

  const ordinary = await runWywTransform(source, "atomic-slug.ts", {
    classNameSlug: "styles-[title]",
    output: "atomic",
  });
  assert.match(readExportedClassName(ordinary.code, "abcdefgh"), /^styles-abcdefgh dx-/u);
}

async function testAtomRegistryRejectsCollisions() {
  // These two values share the value code "fj0k4bnh": the first 64 bits of the
  // SHA-256 of their sources are equal modulo 36^8, found by a search over
  // "<n>px". One key and one value code make one atom name for two bodies.
  const build = (value: string) =>
    runWywTransform(
      `import { css } from "dx-styles";\nexport const box = css({ outlineOffset: "${value}" });`,
      "atomic-collision.ts",
      { output: "atomic" },
    );

  const first = await build("1428248px");
  assert.match(
    first.cssText ?? "",
    /\.dx-[0-9a-z]+_fj0k4bnh\{outline-offset:1428248px;\}/u,
  );
  // Building the same file again registers the same body: no error.
  await build("1428248px");
  await assert.rejects(
    build("4382821px"),
    /produces the atom "dx-[0-9a-z]+_fj0k4bnh" for "outline-offset:4382821px;", but the build already has it for "outline-offset:1428248px;"\. This is a hash collision/u,
  );
}

async function main() {
  testRuntimeHelpers();
  testCxKeepsLastAtomPerKey();
  testRuntimeKeyframes();
  testRuntimeStyleHandles();
  testRecipePropSplitting();
  await testBuiltRootEntryStyleHandles();
  await testBuiltPreevalRuntimeModule();
  testPreevalRuntimeHelpers();
  testRuntimeSerializerPreservesSpecialDataProperties();
  testStyleObjectsPreserveSpecialDataProperties();
  testProcessorRuntimeDefinitionsPreserveSpecialMatches();
  testRecipeRuntimeDefinitionKeepsReadableClassNames();
  testSlotRecipeRuntimeDefinitionKeepsReadableClassNames();
  testRecipeRuntimeDefinitionDisambiguatesReadableLabels();
  testRecipeRuntimeDefinitionMinifiedClassNamesAreStable();
  testPackageExports();
  await testPackageExportConditionResolution();
  await testCssTransform();
  await testFallbackArraySerialization();
  await testLayerOptionIsOffByDefault();
  await testLayerOptionWrapsSemanticRules();
  await testLayerOptionRejectsAtomicOutput();
  await testLayerOptionRejectsInvalidNames();
  testLayerOptionAcceptsCssIdentifiers();
  testLayerOptionKeepsTopLevelKeyframesOutside();
  await testCssTransformComposesPublicStyleHandles();
  await testCssTransformRejectsNestedStyleHandles();
  await testCssTransformRejectsClassValuesInSelectorKeys();
  await testCssTransformRejectsEmbeddedDescriptorValues();
  await testCssRtlTransform();
  await testCssRtlTransformPreservesNestedScopes();
  await testCssRtlTransformRespectsNoFlip();
  await testCssRtlTransformPreservesAuthoredRtlSelector();
  await testCssRtlTransformLeavesPlainStylesUnchanged();
  await testCssRtlTransformRejectsInvalidMarkers();
  await testCssTransformRejectsUnsupportedScalars();
  await testCssStaticParityMatrix();
  await testSemanticOutputIsUnchanged();
  await testAtomicCssEmitsOneAtomPerDeclaration();
  await testAtomicNamesDependOnlyOnTheDeclaration();
  await testAtomicCustomPropertiesKeepTheirCase();
  await testAtomicSelectorsMatchTheSemanticModel();
  await testAtomicStyleReferencesInsideIsAndWhere();
  await testAtomicRulesForOtherElementsTieWithTheirOwnAtoms();
  await testAtomicRulesForOtherElementsLoseToOwnLonghands();
  await testAtomicOrderCheckSkipsRulesForOtherElements();
  await testAtomicOrderRules();
  await testAtomicOrderErrors();
  await testAtomicPhysicalAndFlowRelativeHint();
  await testAtomicFlowRelativeCornersMeetPhysicalOnes();
  await testAtomicCornerShorthandsNest();
  await testAtomicAllowedOrders();
  await testAtomicSelectorsReadClassesAsTokens();
  await testAtomicFallbackArrayIsOneAtom();
  await testAtomicRelativeUrlsDependOnTheBuildRoot();
  await testAtomicVendorPrefixesMatchTheSemanticModel();
  await testAtomicBuildsWithAnyPreprocessor();
  await testAtomicShorthandFamilies();
  await testAtomicRecipesKeepTheLastAtomPerKey();
  await testAtomicStyleHandlesComposeByKey();
  await testAtomicOrderCheckTellsRelativeUrlsOfModulesApart();
  await testAtomicStyleLabel();
  await testAtomicInlineKeyframesMatchTheSemanticModel();
  await testAtomicKeyframesKeepTheirConditions();
  await testAtomicGlobalAnimationSharesTheKeyOfAnimation();
  await testAtomicExplainListsAtoms();
  await testAtomicExplainFindsAtomsOfStyleHandles();
  await testAtomShapedClassNameSlugFails();
  await testAtomRegistryRejectsCollisions();
  await testCreateVarTransform();
  await testCreateVarCrossFileStaticTransform();
  await testKeyframesTransform();
  await testKeyframesTransformRejectsInvalidConfigs();
  await testKeyframesUsageSurfaces();
  await testKeyframesCrossFileStaticTransform();
  await testCssInlineKeyframesScoping();
  await testCreateTokenContractTransform();
  await testCreateTokenContractCrossFileStaticTransform();
  await testRecipeTransform();
  await testRecipeTransformMinifiesClassNames();
  await testRecipeTransformMinifyDisambiguatesSegments();
  await testRecipeTransformDisambiguatesReadableSegments();
  await testRecipeRtlTransform();
  await testRecipeTransformUsesSafeVariantSelectors();
  await testRecipeTransformRejectsMalformedCompoundVariants();
  await testSlotRecipeTransform();
  await testSlotRecipeTransformMinifiesClassNames();
  await testSlotRecipeRtlTransform();
  await testSlotRecipeTransformUsesSafeSlotSelectors();
  await testSlotRecipeTransformRejectsMalformedCompoundVariants();
  await testThemeTransform();
  await testThemeTransformRejectsPartialContract();
  await testThemeTransformRejectsInvalidRootValues();
  await testExplainMetadataTransform();
  testExplainManifestFormatting();
  testKeyframesExplainFormatting();
  testExplainManifestHandlesAmbiguousComposeRefs();
  await testDiagnosticsTransform();
  await testDiagnosticsDoNotRequireMetadataOutput();
  await testDiagnosticsRespectRtlMarkers();
  await testSharedLibraryBuildPreservesIgnoredSourceDeclarations();
  await testSharedLibraryBuildExtractsDirectDxStylesImports();
  await testSharedLibraryBuildAllowsOrdinaryLocalClassExports();
  await testSharedLibraryBuildSkipsNonTaggedDxStylesImports();
  await testSharedLibraryBuildSkipsAliasedRuntimeUtilityImports();
  await testSharedLibraryBuildSkipsNonDxStylesTags();
  await testSharedLibraryBuildRemovesCssArtifactsWhenDxStylesImportIsRemoved();
  await testSharedLibraryBuildRemovesArtifactsWhenDxStylesSourceIsDeleted();
}

await main();
