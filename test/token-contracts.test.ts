import { describe, expect, it } from "bun:test";
import { execFileSync } from "node:child_process";
import { join } from "node:path";

import { findDxStylesExplainPayload } from "../processors/explain-schema";
import { buildContract, compareCodePoints, parseVarRef } from "../src/contract-core";
import { type AnyPart, createTokenContract } from "../src/index";
import { createDxStylesExplainManifest, formatDxStylesExplainReport } from "../tooling/explain";
import { errorOf, projectRoot, transformStyles } from "./wyw-transform";

/**
 * Token contracts beyond the single names and defaults of the naming vectors:
 * the leaves of a contract among each other, two contracts of a file, and the
 * hash of names in every locale.
 *
 * Needs the compiled processors and `dist/`: run `bun run build:wyw` and
 * `bun run build:js` first.
 */

const fixture = (name: string) => join(projectRoot, ".tmp", "token-contracts", name);

/** Transforms a module that declares contracts with the import of `createTokenContract`. */
function transformContracts(name: string, ...lines: readonly string[]) {
  return transformStyles(
    ['import { createTokenContract } from "dx-styles";', ...lines].join("\n"),
    fixture(name),
  );
}

function namesOf(shape: unknown, options: unknown): Record<string, string> {
  return Object.fromEntries(
    buildContract(shape, options).leaves.map((leaf) => [leaf.path.join("."), leaf.name]),
  );
}

describe("leaves of a contract", () => {
  it("keep the hashed names of the others when one leaf gets a $name", () => {
    const options = { naming: "hash", prefix: "acme-button" };
    const before = namesOf({ bg: null, color: { fg: null }, gap: null }, options);
    const after = namesOf({ bg: null, color: { fg: { $name: "fg" } }, gap: null }, options);

    expect(after).toEqual({ ...before, "color.fg": "--acme-button-fg" });
    expect(before["color.fg"]).toMatch(/^--acme-button-[a-z0-9]+$/u);
  });

  it("carry their default in the reference and in the leaf list", () => {
    const definition = buildContract(
      { bg: { $default: " red " }, fg: null, gap: { $default: 0 } },
      { prefix: "acme" },
    );

    expect(definition.contract).toEqual({
      bg: "var(--acme-bg, red)",
      fg: "var(--acme-fg)",
      gap: "var(--acme-gap, 0)",
    });
    expect(definition.leaves).toEqual([
      { default: "red", name: "--acme-bg", path: ["bg"], stability: "stable" },
      { name: "--acme-fg", path: ["fg"], stability: "stable" },
      { default: "0", name: "--acme-gap", path: ["gap"], stability: "stable" },
    ]);
  });

  it("take the path name for the leaf forms of plain JavaScript that 1.x took", () => {
    const shape = { a: 4, b: true, c: ["x"], d: undefined };

    expect(namesOf(shape, { prefix: "acme" })).toEqual({
      a: "--acme-a",
      b: "--acme-b",
      c: "--acme-c",
      d: "--acme-d",
    });
  });
});

// The handle that a library publishes for the root of its toolbar.
const toolbarRoot = {
  block: "acme-toolbar",
  className: "acme-toolbar",
  is: { vertical: "&[data-vertical]" },
  key: "root",
  kind: "dx-styles/part",
  not: { vertical: "&:not([data-vertical])" },
  selector: ".acme-toolbar",
  version: 1,
  when: { vertical: ".acme-toolbar[data-vertical]" },
} as const satisfies AnyPart;

describe("labels of a contract", () => {
  const labelsOf = (shape: unknown, options: Readonly<Record<string, unknown>>): unknown[] =>
    buildContract(shape, { prefix: "acme", ...options }).leaves.map((leaf) =>
      Object.fromEntries(
        Object.entries(leaf).filter(([key]) => key !== "name" && key !== "path"),
      ),
    );

  it("hold for each leaf that sets none of its own", () => {
    const options = {
      category: "Palette",
      declaredOn: ["themes", toolbarRoot],
      deprecated: true,
      stability: "experimental",
    };
    const labels = {
      category: "Palette",
      declaredOn: ["themes", { block: "acme-toolbar", part: "root" }],
      deprecated: true,
      stability: "experimental",
    };

    expect(labelsOf({ color: { bg: null }, fg: { $name: "fg" } }, options)).toEqual([
      labels,
      labels,
    ]);
    expect(labelsOf({ bg: null }, {})).toEqual([{ stability: "stable" }]);
  });

  it("give way to the labels of a leaf, one by one", () => {
    const options = { category: "Palette", declaredOn: ["themes"], deprecated: true };

    expect(
      labelsOf(
        {
          bg: { $category: "Surface", $description: "The background." },
          fg: { $deprecated: "Use text.", $stability: "experimental" },
          gap: { $category: undefined, $declaredOn: [] },
        },
        options,
      ),
    ).toEqual([
      {
        category: "Surface",
        declaredOn: ["themes"],
        deprecated: true,
        description: "The background.",
        stability: "stable",
      },
      {
        category: "Palette",
        declaredOn: ["themes"],
        deprecated: "Use text.",
        stability: "experimental",
      },
      { category: "Palette", declaredOn: [], deprecated: true, stability: "stable" },
    ]);
  });

  it("make a contract internal by default when its names are hashed", () => {
    const isInternal = (options: Readonly<Record<string, unknown>>) =>
      buildContract({ bg: null }, { prefix: "acme", ...options }).internal;

    expect(isInternal({})).toBe(false);
    expect(isInternal({ internal: true })).toBe(true);
    expect(isInternal({ naming: "hash" })).toBe(true);
    expect(isInternal({ internal: false, naming: "hash" })).toBe(false);
  });

  it("change nothing in the build output or in the contract of the runtime", async () => {
    const shape = (labels: string) => `{ bg: { $default: "red"${labels} }, color: { fg: null } }`;
    const plain = await transformContracts(
      "plain.ts",
      `export const tokens = createTokenContract(${shape("")}, { prefix: "acme" });`,
    );
    const labelled = await transformContracts(
      "labelled.ts",
      `const root = ${JSON.stringify(toolbarRoot)};`,
      `export const tokens = createTokenContract(${shape(', $category: "Surface", $declaredOn: [root], $deprecated: "Use fg.", $description: "The background.", $stability: "experimental"')}, { prefix: "acme", category: "Palette", declaredOn: ["themes"], deprecated: true, internal: true, stability: "stable" });`,
    );
    const contractOf = (code: string) => code.slice(code.indexOf("export const tokens"));

    expect(contractOf(labelled.code)).toBe(contractOf(plain.code));
    expect(contractOf(plain.code)).toContain('"var(--acme-bg, red)"');
    expect(labelled.cssText ?? "").toBe("");

    const contract = createTokenContract(
      { bg: { $category: "Surface", $declaredOn: [toolbarRoot] }, fg: null },
      { declaredOn: ["themes"], prefix: "acme" },
    );
    expect(contract).toEqual({ bg: "var(--acme-bg)", fg: "var(--acme-fg)" });
    expect(Object.isFrozen(contract)).toBe(false);
  });
});

describe("two contracts of one file", () => {
  it("fail the build when they share a hashed name", async () => {
    const message = await errorOf(() =>
      transformContracts(
        "same-hashed-name.ts",
        'export const toolbar = createTokenContract({ gap: null, bg: null }, { prefix: "acme", naming: "hash" });',
        'export const button = createTokenContract({ bg: null }, { prefix: "acme", naming: "hash" });',
      ),
    );
    const name = parseVarRef(
      createTokenContract({ bg: null }, { naming: "hash", prefix: "acme" }).bg,
    )?.name;

    expect(name).toMatch(/^--acme-/u);
    expect(message).toContain(
      `dx-styles createTokenContract() contracts "toolbar" and "button" of one file both have the name ${name}.`,
    );
  });

  it("fail the build when a readable name is the hashed name of another", async () => {
    const [name] = Object.values(namesOf({ bg: null }, { naming: "hash", prefix: "acme" }));
    const message = await errorOf(() =>
      transformContracts(
        "readable-and-hashed-name.ts",
        `export const toolbar = createTokenContract({ bg: { $name: "${name}" } }, { prefix: "contoso" });`,
        'export const button = createTokenContract({ bg: null }, { prefix: "acme", naming: "hash" });',
      ),
    );

    expect(message).toContain(`contracts "toolbar" and "button" of one file both have the name ${name}`);
  });

  it("may share a readable name, as in 1.x", async () => {
    const { code } = await transformContracts(
      "same-readable-name.ts",
      'export const toolbar = createTokenContract({ bg: null }, { prefix: "acme" });',
      'export const button = createTokenContract({ bg: null }, { prefix: "acme" });',
    );

    expect(code.match(/var\(--acme-bg\)/gu)).toHaveLength(2);
  });

  it("have hashed names of their own under two prefixes", async () => {
    const { code } = await transformContracts(
      "two-hashed-contracts.ts",
      'export const toolbar = createTokenContract({ gap: null }, { prefix: "acme-toolbar", naming: "hash" });',
      'export const button = createTokenContract({ gap: null }, { prefix: "acme-button", naming: "hash" });',
    );

    expect(code).toMatch(/var\(--acme-toolbar-[a-z0-9]+\)/u);
    expect(code).toMatch(/var\(--acme-button-[a-z0-9]+\)/u);
  });
});

describe("the order of keys under a hash", () => {
  it("is the order of code points", () => {
    const keys = ["a", "Z", "aa", "é", "\uffff", "\u{10400}", "", "a-", "B", "\ue000", "~"];

    expect([...keys].sort(compareCodePoints)).toEqual(
      [...keys].sort((left, right) => Buffer.compare(Buffer.from(left), Buffer.from(right))),
    );
  });

  it("sorts the frames of a keyframes explain record", async () => {
    const { metadata } = await transformStyles(
      [
        'import { keyframes } from "dx-styles";',
        "export const spin = keyframes({",
        '  from: { opacity: 0 }, "50%": { opacity: 0.5 }, TO: { opacity: 1 }, "100%": { opacity: 1 },',
        "});",
      ].join("\n"),
      fixture("frames.ts"),
      { pluginOptions: { outputMetadata: true } },
    );
    const [entry] = findDxStylesExplainPayload(metadata?.processors[0]?.artifacts ?? [])?.entries ?? [];

    expect(entry).toMatchObject({ frames: ["100%", "50%", "TO", "from"], kind: "keyframes" });
  });

  it("sorts the axes of a compound variant in an explain report", async () => {
    const { metadata } = await transformStyles(
      [
        'import { recipe } from "dx-styles";',
        "export const button = recipe({",
        '  variants: { size: { sm: {} }, Tone: { brand: {} } },',
        '  compoundVariants: [{ size: "sm", Tone: "brand", css: { color: "red" } }],',
        "});",
      ].join("\n"),
      fixture("compound.ts"),
      { pluginOptions: { outputMetadata: true } },
    );
    const entries = findDxStylesExplainPayload(metadata?.processors[0]?.artifacts ?? [])?.entries ?? [];
    const compound = entries.find((entry) => entry.node === "compound");

    if (metadata === undefined || compound === undefined) {
      throw new Error("Expected explain metadata with a compound variant.");
    }

    const manifest = createDxStylesExplainManifest(metadata, { source: "compound.ts" });
    expect(formatDxStylesExplainReport(manifest, [compound.className])).toContain(
      "matches: Tone=brand, size=sm",
    );
  });

  // In a Danish locale "aa" sorts after "z", and in a Lithuanian one "y" before "k".
  it("does not depend on the locale of the process", () => {
    const script = `
      import { css } from "dx-styles";
      import { createRuntimeClassName, stableStringify } from "./style-primitives.js";
      const style = { zoom: 1, aaa: 1, Z: 1, y: 1, k: 1 };
      console.log(JSON.stringify([
        [..."zky"].sort((left, right) => left.localeCompare(right)).join(""),
        ["aa", "z"].sort((left, right) => left.localeCompare(right)).join(""),
        stableStringify(style),
        createRuntimeClassName("dxs", style),
        css(style),
      ]));
    `;
    const run = (locale: string) =>
      JSON.parse(
        execFileSync("node", ["--input-type=module", "--eval", script], {
          cwd: projectRoot,
          encoding: "utf8",
          env: { ...process.env, LC_ALL: locale },
        }),
      ) as readonly [string, string, string, string, string];

    const danish = run("da_DK.UTF-8");
    const lithuanian = run("lt_LT.UTF-8");
    const [, , text, buildName, runtimeName] = run("en_US.UTF-8");

    expect(danish[1]).toBe("zaa");
    expect(lithuanian[0]).toBe("ykz");
    expect(text).toBe('{"Z":1,"aaa":1,"k":1,"y":1,"zoom":1}');
    expect(runtimeName).toBe(buildName);
    expect(danish.slice(2)).toEqual([text, buildName, runtimeName]);
    expect(lithuanian.slice(2)).toEqual([text, buildName, runtimeName]);
  });
});
