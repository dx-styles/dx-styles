import { describe, expect, it } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { type AtRule, type Container, parse, type Rule } from "postcss";

import { projectRoot, transformStyles } from "./wyw-transform.ts";

interface ExpectedRule {
  readonly atRules?: readonly string[];
  readonly declarations: readonly string[];
  readonly selector: string;
}

interface Vector {
  readonly name: string;
  readonly rules: readonly ExpectedRule[];
  readonly style: Record<string, unknown>;
}

const vectors = JSON.parse(readFileSync(join(projectRoot, "test/rtl-vectors.json"), "utf8")) as readonly Vector[];

/** One declaration of a rule that mirrors under rtl: its enclosing at-rules, selector and text. */
type RtlDeclaration = string;

function splitSelectorList(selector: string): string[] {
  const items: string[] = [];
  let depth = 0;
  let current = "";

  for (const char of selector) {
    if (char === "(" || char === "[") depth += 1;
    if (char === ")" || char === "]") depth -= 1;
    if (char === "," && depth === 0) {
      items.push(current);
      current = "";
    } else {
      current += char;
    }
  }

  items.push(current);
  return items.map((item) => item.trim().replace(/\s+/gu, " "));
}

/**
 * The declarations of the rules whose selector holds `:dir(rtl)`, with the
 * style's class (and an atom class, however often it repeats) written `.x`.
 */
function readRtlDeclarations(cssText: string, classPattern: RegExp): RtlDeclaration[] {
  const found: RtlDeclaration[] = [];

  parse(cssText).walkRules((rule: Rule) => {
    if (!rule.selector.includes(":dir(rtl)")) {
      return;
    }

    const atRules: string[] = [];
    for (
      let parent = rule.parent as Container | undefined;
      parent !== undefined && parent.type !== "root";
      parent = parent.parent as Container | undefined
    ) {
      if (parent.type === "atrule") {
        atRules.unshift(`@${(parent as AtRule).name} ${(parent as AtRule).params}`);
      }
    }

    const selector = splitSelectorList(rule.selector.replace(classPattern, ".x")).join(", ");
    rule.walkDecls((declaration) => {
      if (!/^-(?:webkit|moz|ms)-/u.test(declaration.prop)) {
        found.push(`${[...atRules, selector].join(" ")} { ${declaration.prop}:${declaration.value} }`);
      }
    });
  });

  return found.sort();
}

function mirroredDeclarations(vector: Vector): ReadonlySet<string> {
  return new Set(vector.rules.flatMap((rule) => rule.declarations));
}

function expectedDeclarations(vector: Vector): RtlDeclaration[] {
  return vector.rules
    .flatMap((rule) =>
      rule.declarations.map(
        (declaration) => `${[...(rule.atRules ?? []), rule.selector].join(" ")} { ${declaration} }`,
      ),
    )
    .sort();
}

const PSEUDO_ELEMENT_BEFORE_DIR = /(?:::[\w-]+|:(?:after|before|first-letter|first-line)\b)[^,]*:dir\(/u;

/**
 * What no `$rtl` output may hold: a selector with `:dir(` after a
 * pseudo-element, which browsers drop, and a rule without `:dir(rtl)` that
 * holds a mirrored declaration, which would apply in both directions.
 */
function readInvalidRtlRules(cssText: string, mirrored: ReadonlySet<string>): string[] {
  const found: string[] = [];

  parse(cssText).walkRules((rule: Rule) => {
    splitSelectorList(rule.selector)
      .filter((item) => PSEUDO_ELEMENT_BEFORE_DIR.test(item))
      .forEach((item) => found.push(`pseudo-element before :dir(): ${item}`));

    if (!rule.selector.includes(":dir(rtl)")) {
      rule.walkDecls((declaration) => {
        if (mirrored.has(`${declaration.prop}:${declaration.value}`)) {
          found.push(`mirrored outside :dir(rtl): ${rule.selector} { ${declaration.prop}:${declaration.value} }`);
        }
      });
    }
  });

  return found;
}

async function buildVector(vector: Vector, output: "atomic" | "semantic", index: number) {
  const { cssText } = await transformStyles(
    `import { css } from "dx-styles";\nexport const root = css(${JSON.stringify(vector.style)});\n`,
    join(projectRoot, "test/fixtures/rtl-vectors", `vector-${index}.${output}.ts`),
    { dxStyles: { output } },
  );

  return cssText;
}

describe("$rtl golden vectors", () => {
  vectors.forEach((vector, index) => {
    it(`writes the override in the element's own compound, semantic: ${vector.name}`, async () => {
      const cssText = await buildVector(vector, "semantic", index);

      expect(readRtlDeclarations(cssText, /\.root_[\w-]+/gu)).toEqual(expectedDeclarations(vector));
      expect(cssText).not.toMatch(/:dir\(rtl\)\s+[.&]/u);
      expect(readInvalidRtlRules(cssText, mirroredDeclarations(vector))).toEqual([]);
    });

    it(`writes the override in the element's own compound, atomic: ${vector.name}`, async () => {
      const cssText = await buildVector(vector, "atomic", index);

      expect(readRtlDeclarations(cssText, /(\.dx-[a-z0-9]+_[a-z0-9]+)\1*/gu)).toEqual(
        expectedDeclarations(vector),
      );
      expect(cssText).not.toMatch(/:dir\(rtl\)\s+[.&]/u);
      expect(readInvalidRtlRules(cssText, mirroredDeclarations(vector))).toEqual([]);
    });
  });
});

describe("authored :dir(rtl) forms next to $rtl", () => {
  it("merges an authored &:dir(rtl) with the generated override into one rule", async () => {
    const { cssText } = await transformStyles(
      `import { css } from "dx-styles";\nexport const root = css({ $rtl: true, paddingLeft: "4px", "&:dir(rtl)": { color: "red" } });\n`,
      join(projectRoot, "test/fixtures/rtl-vectors/authored-element.ts"),
    );

    expect(cssText).not.toContain(":dir(rtl):dir(rtl)");
    expect(cssText.match(/\.root_[\w-]+:dir\(rtl\)\{/gu)?.length).toBe(1);
    expect(cssText).toMatch(/\.root_[\w-]+:dir\(rtl\)\{padding-left:0;padding-right:4px;color:red;\}/u);
  });

  it("emits an authored :dir(rtl) & after the generated rule, with its own selector", async () => {
    const { cssText } = await transformStyles(
      `import { css } from "dx-styles";\nexport const root = css({ $rtl: true, ":dir(rtl) &": { paddingLeft: "2px" }, paddingLeft: "4px" });\n`,
      join(projectRoot, "test/fixtures/rtl-vectors/authored-ancestor.ts"),
    );
    const generated = /\.root_[\w-]+:dir\(rtl\)\{padding-left:0;padding-right:4px;\}/u.exec(cssText);
    const authored = /:dir\(rtl\) \.root_[\w-]+\{padding-left:2px;\}/u.exec(cssText);

    expect(generated).not.toBeNull();
    expect(authored).not.toBeNull();
    expect((generated?.index ?? 0) < (authored?.index ?? 0)).toBe(true);
  });

  it("emits an authored :dir(rtl) & inside a pseudo-element key after the generated rule", async () => {
    const { cssText } = await transformStyles(
      `import { css } from "dx-styles";\nexport const root = css({ $rtl: true, "&::before": { left: "1px", ":dir(rtl) &": { left: "5px" } } });\n`,
      join(projectRoot, "test/fixtures/rtl-vectors/authored-ancestor-pseudo.ts"),
    );
    const generated = /\.root_[\w-]+:dir\(rtl\)::before\{left:auto;right:1px;\}/u.exec(cssText);
    const authored = /:dir\(rtl\) \.root_[\w-]+::before\{left:5px;\}/u.exec(cssText);

    expect(generated).not.toBeNull();
    expect(authored).not.toBeNull();
    expect((generated?.index ?? 0) < (authored?.index ?? 0)).toBe(true);
  });

  for (const [order, source] of [
    [
      "after",
      `{ $rtl: true, "&::before": { left: "8px", marginLeft: "2px" }, "&:dir(rtl)::before": { color: "red" } }`,
    ],
    [
      "before",
      `{ $rtl: true, "&:dir(rtl)::before": { color: "red" }, "&::before": { left: "8px", marginLeft: "2px" } }`,
    ],
  ] as const) {
    for (const output of ["semantic", "atomic"] as const) {
      it(`merges an authored &:dir(rtl)::before written ${order} the &::before key, ${output}`, async () => {
        const { cssText } = await transformStyles(
          `import { css } from "dx-styles";\nexport const root = css(${source});\n`,
          join(projectRoot, "test/fixtures/rtl-vectors", `authored-element-pseudo-${order}.${output}.ts`),
          { dxStyles: { output } },
        );
        const declarations = readRtlDeclarations(cssText, /(\.root_[\w-]+|(\.dx-[a-z0-9]+_[a-z0-9]+)\2*)/gu);

        expect(declarations).toEqual(
          [
            ".x:dir(rtl)::before { color:red }",
            ".x:dir(rtl)::before { left:auto }",
            ".x:dir(rtl)::before { margin-left:0 }",
            ".x:dir(rtl)::before { margin-right:2px }",
            ".x:dir(rtl)::before { right:8px }",
          ].sort(),
        );
        expect(cssText).not.toContain(":dir(rtl):dir(rtl)");
      });
    }
  }

  it("does not mirror an authored &:dir(rtl)::before", async () => {
    const { cssText } = await transformStyles(
      `import { css } from "dx-styles";\nexport const root = css({ $rtl: true, "&:dir(rtl)::before": { left: "5px" } });\n`,
      join(projectRoot, "test/fixtures/rtl-vectors/authored-element-pseudo-mirrored.ts"),
    );

    expect(readRtlDeclarations(cssText, /\.root_[\w-]+/gu)).toEqual([".x:dir(rtl)::before { left:5px }"]);
  });

  it("merges an authored &:dir(rtl) inside a pseudo-element key into the generated rule", async () => {
    const { cssText } = await transformStyles(
      `import { css } from "dx-styles";\nexport const root = css({ $rtl: true, "&::before": { left: "1px", "&:dir(rtl)": { color: "red" } } });\n`,
      join(projectRoot, "test/fixtures/rtl-vectors/authored-element-inside-pseudo.ts"),
    );

    expect(cssText).toMatch(/\.root_[\w-]+:dir\(rtl\)::before\{left:auto;right:1px;color:red;\}/u);
    expect(cssText).not.toContain("::before:dir(rtl)");
  });

  for (const [name, style, fix] of [
    ["the element", `{ $rtl: true, paddingLeft: "4px", ":dir(rtl) &": { paddingLeft: "2px" } }`, `"&:dir(rtl)"`],
    [
      "a pseudo-element",
      `{ $rtl: true, "&::before": { paddingLeft: "4px", ":dir(rtl) &": { paddingLeft: "2px" } } }`,
      `"&:dir(rtl)::before"`,
    ],
  ] as const) {
    it(`names the key that merges when an authored :dir(rtl) & meets the override of ${name} in the atomic output`, async () => {
      const error = await transformStyles(
        `import { css } from "dx-styles";\nexport const root = css(${style});\n`,
        join(projectRoot, "test/fixtures/rtl-vectors", `authored-ancestor-atomic-${name.replace(/\W+/gu, "-")}.ts`),
        { dxStyles: { output: "atomic" } },
      ).then(
        () => null,
        (caught: unknown) => (caught instanceof Error ? caught.message : String(caught)),
      );

      expect(error).toContain(`write the key ":dir(rtl) &" as ${fix}, which merges with the override of $rtl`);
    });
  }

  it("builds the atomic output once the key is written as &:dir(rtl)", async () => {
    const { cssText } = await transformStyles(
      `import { css } from "dx-styles";\nexport const root = css({ $rtl: true, paddingLeft: "4px", "&:dir(rtl)": { paddingLeft: "2px" } });\n`,
      join(projectRoot, "test/fixtures/rtl-vectors/authored-element-atomic.ts"),
      { dxStyles: { output: "atomic" } },
    );

    expect(readRtlDeclarations(cssText, /(\.dx-[a-z0-9]+_[a-z0-9]+)\1*/gu)).toEqual([
      ".x:dir(rtl) { padding-left:2px }",
      ".x:dir(rtl) { padding-right:4px }",
    ]);
  });

  it("writes the generated declarations the author did not set, then the author's in their order", async () => {
    const { cssText } = await transformStyles(
      `import { css } from "dx-styles";\nexport const root = css({ $rtl: true, paddingLeft: "4px", "&:dir(rtl)": { padding: "1px", paddingLeft: "2px" } });\n`,
      join(projectRoot, "test/fixtures/rtl-vectors/authored-element-shorthand.ts"),
    );

    expect(cssText).toMatch(/\.root_[\w-]+:dir\(rtl\)\{padding-right:4px;padding:1px;padding-left:2px;\}/u);
  });
});
