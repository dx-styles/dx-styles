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

function expectedDeclarations(vector: Vector): RtlDeclaration[] {
  return vector.rules
    .flatMap((rule) =>
      rule.declarations.map(
        (declaration) => `${[...(rule.atRules ?? []), rule.selector].join(" ")} { ${declaration} }`,
      ),
    )
    .sort();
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
    });

    it(`writes the override in the element's own compound, atomic: ${vector.name}`, async () => {
      const cssText = await buildVector(vector, "atomic", index);

      expect(readRtlDeclarations(cssText, /(\.dx-[a-z0-9]+_[a-z0-9]+)\1*/gu)).toEqual(
        expectedDeclarations(vector),
      );
      expect(cssText).not.toMatch(/:dir\(rtl\)\s+[.&]/u);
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
});
