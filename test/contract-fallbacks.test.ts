import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";

import * as root from "../src/index";
import * as testSupport from "../src/test-support";
import { projectRoot, transformStyles } from "./wyw-transform";

/**
 * An application on 1.x that uses the contract of a library built with a later
 * dx-styles, whose leaves may carry a fallback: a value, or another leaf's
 * reference with its own fallback.
 *
 * The build cases need the compiled processors and `dist/`: run
 * `bun run build:wyw` and `bun run build:js` first.
 */

// The published contract of the library, as its built module holds it.
const contract = {
  border: {
    // A default that names a leaf whose default names a third one.
    width: "var(--acme-button-border-width, var(--acme-border-width, var(--acme-line, 1px)))",
  },
  color: {
    // A default that names another leaf.
    background: "var(--acme-button-background, var(--acme-color-primary))",
    // No default.
    text: "var(--acme-button-text)",
  },
  // An explicit name, without and with a default.
  brand: "var(--brand)",
  brandHover: "var(--brand-hover, var(--brand))",
  // Hashed names.
  gap: "var(--acme-button-1x4k9sz)",
  inset: "var(--acme-button-9f03bk, 0)",
  // A value.
  radius: "var(--acme-button-radius, 4px)",
  ring: "var(--acme-button-ring, var(--dx-styles-empty,))",
  shadow: 'var(--acme-button-shadow, 0 1px 2px rgba(0, 0, 0, 0.2), url("a)b.svg"))',
};

const values = {
  border: { width: "2px" },
  brand: "tan",
  brandHover: "teal",
  color: { background: "navy", text: "white" },
  gap: 8,
  inset: "1px",
  radius: 6,
  ring: "none",
  shadow: "none",
};

const assignments = {
  "--acme-button-1x4k9sz": 8,
  "--acme-button-9f03bk": "1px",
  "--acme-button-background": "navy",
  "--acme-button-border-width": "2px",
  "--acme-button-radius": 6,
  "--acme-button-ring": "none",
  "--acme-button-shadow": "none",
  "--acme-button-text": "white",
  "--brand": "tan",
  "--brand-hover": "teal",
};

// The same contract without the fallbacks, as 1.x builds it.
const plainContract = {
  border: { width: "var(--acme-button-border-width)" },
  brand: "var(--brand)",
  brandHover: "var(--brand-hover)",
  color: { background: "var(--acme-button-background)", text: "var(--acme-button-text)" },
  gap: "var(--acme-button-1x4k9sz)",
  inset: "var(--acme-button-9f03bk)",
  radius: "var(--acme-button-radius)",
  ring: "var(--acme-button-ring)",
  shadow: "var(--acme-button-shadow)",
};

/** The declarations of every rule of a sheet, by the name of the constant that holds its class. */
function declarationsByName(cssText: string): Map<string, string[]> {
  return new Map(
    [...cssText.matchAll(/\.([A-Za-z]+)_\w+\{([^{}]*)\}/gu)].map((match) => [
      match[1],
      match[2].split(";").filter((declaration) => declaration !== ""),
    ]),
  );
}

describe("contract leaves with fallbacks at run time", () => {
  for (const [entryName, entry] of [
    ["dx-styles", root],
    ["dx-styles/test-support", testSupport],
  ] as const) {
    it(`are set by assignVars of ${entryName}`, () => {
      expect(entry.assignVars(contract, values)).toEqual(assignments);
      expect(entry.assignVars(contract, { color: { background: "red" } })).toEqual({
        "--acme-button-background": "red",
      });
    });

    it(`are set by createTheme of ${entryName}`, () => {
      // The run-time class name is a hash of the assignments.
      expect(entry.createTheme(contract, values)).toBe(entry.createTheme(plainContract, values));
    });
  }

  it("are set by setVar and named by varName", () => {
    expect(root.setVar(contract.radius, 6)).toEqual({ "--acme-button-radius": 6 });
    expect(root.setVar(contract.border.width, "2px")).toEqual({
      "--acme-button-border-width": "2px",
    });
    expect(root.varName(contract.color.background)).toBe("--acme-button-background");
    expect(root.varName(contract.shadow)).toBe("--acme-button-shadow");
  });

  it("lose the whitespace that 1.7.1 kept at the end of the name", () => {
    expect(root.assignVars({ gap: "var(--acme-gap )" }, { gap: 8 })).toEqual({ "--acme-gap": 8 });
    expect(root.varName("var(--acme-gap )")).toBe("--acme-gap");
  });
});

describe("contract leaves with fallbacks in the build", () => {
  let fixtureRoot = "";

  beforeAll(async () => {
    const tempRootBase = join(projectRoot, ".tmp", "contract-fallbacks");
    await mkdir(tempRootBase, { recursive: true });
    fixtureRoot = await mkdtemp(join(tempRootBase, "app-"));
    await writeFile(
      join(fixtureRoot, "acme-kit.js"),
      `export const button = ${JSON.stringify(contract)};\n`,
    );
  });

  afterAll(async () => {
    if (fixtureRoot !== "") {
      await rm(fixtureRoot, { force: true, recursive: true });
    }
  });

  it("are set by assignVars and setVar inside css(), and by createTheme", async () => {
    const { cssText } = await transformStyles(
      [
        'import { assignVars, createTheme, css, setVar, varName } from "dx-styles";',
        'import { button } from "./acme-kit.js";',
        "",
        `const values = ${JSON.stringify(values)};`,
        "",
        "export const assigned = css(assignVars(button, values));",
        "export const partial = css(assignVars(button, { color: { background: 'red' } }));",
        "export const single = css(setVar(button.radius, '6px'), setVar(button.border.width, '2px'));",
        "export const named = css({ [varName(button.shadow)]: 'none' });",
        `export const theme = createTheme(button, ${JSON.stringify(values)});`,
      ].join("\n"),
      join(fixtureRoot, "app.ts"),
    );
    const declarations = declarationsByName(cssText);
    // In CSS a number is a length: the build writes `8` as `8px`.
    const expected = Object.entries(assignments)
      .map(([name, value]) => `${name}:${typeof value === "number" ? `${value}px` : value}`)
      .toSorted();

    expect(declarations.get("assigned")?.toSorted()).toEqual(expected);
    expect(declarations.get("theme")?.toSorted()).toEqual(expected);
    expect(declarations.get("partial")).toEqual(["--acme-button-background:red"]);
    expect(declarations.get("single")).toEqual([
      "--acme-button-radius:6px",
      "--acme-button-border-width:2px",
    ]);
    expect(declarations.get("named")).toEqual(["--acme-button-shadow:none"]);
  });
});
