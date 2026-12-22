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

  // The frames of @keyframes are rules above; the descriptors of @page, @position-try and the like are not.
  parse(cssText).walkAtRules((atRule) => {
    atRule.each((node) => {
      if (node.type === "decl" && mirrored.has(`${node.prop}:${node.value}`)) {
        found.push(`mirrored outside :dir(rtl): @${atRule.name} { ${node.prop}:${node.value} }`);
      }
    });
  });

  return found;
}

/** Where an element is looked at: its direction, its state and the conditions around it. */
interface EvaluationContext {
  /** The classes on ancestors of the element; `x` is the style's own class. */
  readonly ancestors?: readonly string[];
  readonly dir: "ltr" | "rtl";
  readonly hover?: boolean;
  /** Whether every `@media` query holds. */
  readonly media?: boolean;
  /** The class of the element looked at; `x`, the style's own class, when absent. */
  readonly subject?: string;
  readonly target?: "::after" | "::before";
}

/** The style's own class names, semantic and atomic, and those of a recipe. */
const OWN_CLASS = /\.(?:root|chip)_[\w-]+|\.dx-[a-z0-9]+_[a-z0-9]+/gu;

/** The specificity of a compound whose simple selectors all hold in the context, or null. */
function matchCompound(compound: string, context: EvaluationContext, subject: boolean): null | number {
  const parts = compound.match(/\.[\w-]+|:dir\((?:ltr|rtl)\)|:hover|\[[^\]]*\]|html/gu) ?? [];

  if (parts.join("") !== compound) {
    throw new Error(`The evaluator does not read the compound "${compound}".`);
  }

  let classes = 0;
  let types = 0;

  for (const part of parts) {
    if (part === "html") {
      if (subject) return null;
      types += 1;
      continue;
    }

    const holds = part.startsWith(".")
      ? subject
        ? part.slice(1) === (context.subject ?? "x")
        : (context.ancestors ?? []).includes(part.slice(1))
      : part.startsWith(":dir(")
        ? part === `:dir(${context.dir})`
        : part === ":hover"
          ? subject && context.hover === true
          : !subject && part.replace(/["'\s]/gu, "") === `[dir=${context.dir}]`;

    if (!holds) return null;
    classes += 1;
  }

  return subject && !parts.some((part) => part.startsWith(".")) ? null : classes * 1000 + types;
}

function matchSelectorItem(item: string, context: EvaluationContext): null | number {
  const pseudoElement = /::?(?:after|before)$/u.exec(item)?.[0];

  if ((pseudoElement === undefined ? undefined : `::${pseudoElement.replace(/^:+/u, "")}`) !== context.target) {
    return null;
  }

  const compounds = item
    .slice(0, item.length - (pseudoElement?.length ?? 0))
    .trim()
    .split(/\s+/u);
  const specificities = compounds.map((compound, index) =>
    matchCompound(compound, context, index === compounds.length - 1),
  );

  return specificities.some((specificity) => specificity === null)
    ? null
    : specificities.reduce<number>((sum, specificity) => sum + (specificity ?? 0), pseudoElement === undefined ? 0 : 1);
}

/**
 * The values the cascade gives the element in the context: per property, the
 * declaration of the most specific matching selector, the later one of equal
 * specificity. Of the rules inside an at-rule only those of `@media` are read,
 * when the context says that queries hold.
 */
function computedValues(cssText: string, context: EvaluationContext): Record<string, string> {
  const winners = new Map<string, { specificity: number; value: string }>();

  parse(cssText).walkRules((rule: Rule) => {
    for (
      let parent = rule.parent as Container | undefined;
      parent !== undefined && parent.type !== "root";
      parent = parent.parent as Container | undefined
    ) {
      // Only an @media rule styles the element here; @keyframes frames and the like never do.
      if (parent.type !== "atrule" || (parent as AtRule).name.toLowerCase() !== "media" || context.media !== true) {
        return;
      }
    }

    const specificities = splitSelectorList(rule.selector.replace(OWN_CLASS, ".x"))
      .map((item) => matchSelectorItem(item, context))
      .filter((specificity) => specificity !== null);

    if (specificities.length === 0) {
      return;
    }

    const specificity = Math.max(...specificities);
    rule.each((node) => {
      if (node.type === "decl" && !/^-(?:webkit|moz|ms)-/u.test(node.prop)) {
        const winner = winners.get(node.prop);

        if (winner === undefined || specificity >= winner.specificity) {
          winners.set(node.prop, { specificity, value: node.value });
        }
      }
    });
  });

  return Object.fromEntries([...winners].map(([property, { value }]) => [property, value]));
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

  it("keeps the generated declarations next to an authored &:dir(rtl) inside a pseudo-element key", async () => {
    const { cssText } = await transformStyles(
      `import { css } from "dx-styles";\nexport const root = css({ $rtl: true, "&::before": { left: "1px", "&:dir(rtl)": { color: "red" } } });\n`,
      join(projectRoot, "test/fixtures/rtl-vectors/authored-element-inside-pseudo.ts"),
    );

    expect(computedValues(cssText, { dir: "rtl", target: "::before" })).toEqual({
      color: "red",
      left: "auto",
      right: "1px",
    });
    expect(cssText).not.toContain("::before:dir(rtl)");
  });

  for (const { advised, context, expected, fix, name, style } of [
    {
      advised: `{ $rtl: true, paddingLeft: "4px", "&:dir(rtl)": { paddingLeft: "2px" } }`,
      context: { dir: "rtl" },
      expected: { "padding-left": "2px", "padding-right": "4px" },
      fix: `"&:dir(rtl)"`,
      name: "the element",
      style: `{ $rtl: true, paddingLeft: "4px", ":dir(rtl) &": { paddingLeft: "2px" } }`,
    },
    {
      advised: `{ $rtl: true, "&::before": { paddingLeft: "4px" }, "&:dir(rtl)::before": { paddingLeft: "2px" } }`,
      context: { dir: "rtl", target: "::before" },
      expected: { "padding-left": "2px", "padding-right": "4px" },
      fix: `"&:dir(rtl)::before" beside the "&::before" key, not inside it`,
      name: "a pseudo-element",
      style: `{ $rtl: true, "&::before": { paddingLeft: "4px", ":dir(rtl) &": { paddingLeft: "2px" } } }`,
    },
    {
      advised: `{ $rtl: true, "&:hover": { left: "1px", "&:dir(rtl)": { left: "4px" } } }`,
      context: { dir: "rtl", hover: true },
      expected: { left: "4px", right: "1px" },
      fix: `"&:dir(rtl)" inside the "&:hover" key`,
      name: "a state",
      style: `{ $rtl: true, "&:hover": { left: "1px", ":dir(rtl) &": { left: "4px" } } }`,
    },
    {
      advised: `{ $rtl: true, ".acme-page &": { left: "1px", "&:dir(rtl)": { left: "4px" } } }`,
      context: { ancestors: ["acme-page"], dir: "rtl" },
      expected: { left: "4px", right: "1px" },
      fix: `"&:dir(rtl)" inside the ".acme-page &" key`,
      name: "an ancestor key",
      style: `{ $rtl: true, ".acme-page &": { left: "1px", ":dir(rtl) &": { left: "4px" } } }`,
    },
  ] satisfies readonly {
    advised: string;
    context: EvaluationContext;
    expected: Record<string, string>;
    fix: string;
    name: string;
    style: string;
  }[]) {
    it(`names the key that merges when an authored :dir(rtl) & meets the override of ${name} in the atomic output, and the advised style builds`, async () => {
      const fixture = name.replace(/\W+/gu, "-");
      const error = await transformStyles(
        `import { css } from "dx-styles";\nexport const root = css(${style});\n`,
        join(projectRoot, "test/fixtures/rtl-vectors", `authored-ancestor-atomic-${fixture}.ts`),
        { dxStyles: { output: "atomic" } },
      ).then(
        () => null,
        (caught: unknown) => (caught instanceof Error ? caught.message : String(caught)),
      );

      expect(error).toContain(`write the key ":dir(rtl) &" as ${fix}, which merges with the override of $rtl`);

      const { cssText } = await transformStyles(
        `import { css } from "dx-styles";\nexport const root = css(${advised});\n`,
        join(projectRoot, "test/fixtures/rtl-vectors", `authored-ancestor-atomic-${fixture}-advised.ts`),
        { dxStyles: { output: "atomic" } },
      );

      expect(computedValues(cssText, context)).toEqual(expected);
    });
  }

  it("builds a recipe variant that writes the advised key beside a pseudo-element of a $rtl base, atomic", async () => {
    const { cssText } = await transformStyles(
      `import { recipe } from "dx-styles";\nexport const chip = recipe({ base: { $rtl: true, "&::before": { left: "8px" } }, variants: { tone: { flipped: { "&:dir(rtl)::before": { left: "3px" } } } } });\n`,
      join(projectRoot, "test/fixtures/rtl-vectors/authored-element-recipe.ts"),
      { dxStyles: { output: "atomic" } },
    );

    expect(computedValues(cssText, { dir: "rtl", target: "::before" })).toEqual({ left: "3px", right: "8px" });
  });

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

interface ValueCase {
  readonly checks: readonly { readonly context: EvaluationContext; readonly expected: Record<string, string> }[];
  /** The arguments of `css()`. */
  readonly css: string;
  readonly name: string;
  readonly outputs: readonly ("atomic" | "semantic")[];
}

/** A case for each order of two keys of a style with `$rtl`. */
function inBothOrders(
  name: string,
  [first, second]: readonly [string, string],
  rest: Omit<ValueCase, "css" | "name">,
): ValueCase[] {
  return [
    { ...rest, css: `{ $rtl: true, ${first}, ${second} }`, name: `${name}, authored key last` },
    { ...rest, css: `{ $rtl: true, ${second}, ${first} }`, name: `${name}, authored key first` },
  ];
}

const both = ["semantic", "atomic"] as const;
const semanticOnly = ["semantic"] as const;
const media = "@media (min-width: 1px)";

const valueCases: readonly ValueCase[] = [
  ...inBothOrders("a state key and its authored :dir(rtl) form", [
    `"&:hover::before": { left: "8px" }`,
    `"&:hover:dir(rtl)::before": { color: "red" }`,
  ], {
    checks: [
      { context: { dir: "rtl", hover: true, target: "::before" }, expected: { color: "red", left: "auto", right: "8px" } },
      { context: { dir: "ltr", hover: true, target: "::before" }, expected: { left: "8px" } },
    ],
    outputs: both,
  }),
  ...inBothOrders("an ancestor key and its authored :dir(rtl) form", [
    `".acme-page &::before": { left: "8px" }`,
    `".acme-page &:dir(rtl)::before": { color: "red" }`,
  ], {
    checks: [
      {
        context: { ancestors: ["acme-page"], dir: "rtl", target: "::before" },
        expected: { color: "red", left: "auto", right: "8px" },
      },
      { context: { ancestors: ["acme-page"], dir: "ltr", target: "::before" }, expected: { left: "8px" } },
    ],
    outputs: both,
  }),
  ...inBothOrders("a child key and its authored :dir(rtl) form", [
    `"& .acme-icon::before": { left: "8px" }`,
    `"& .acme-icon:dir(rtl)::before": { color: "red" }`,
  ], {
    checks: [
      {
        context: { ancestors: ["x"], dir: "rtl", subject: "acme-icon", target: "::before" },
        expected: { color: "red", left: "auto", right: "8px" },
      },
      { context: { ancestors: ["x"], dir: "ltr", subject: "acme-icon", target: "::before" }, expected: { left: "8px" } },
    ],
    outputs: both,
  }),
  ...[
    [`".acme-chip::before": { left: "8px" }`, `".acme-chip:dir(rtl)::before": { color: "red" }`],
    [`".acme-chip:dir(rtl)::before": { color: "red" }`, `".acme-chip::before": { left: "8px" }`],
  ].map(([first, second], index): ValueCase => ({
    checks: [
      {
        context: { dir: "rtl", subject: "acme-chip", target: "::before" },
        expected: { color: "red", left: "auto", right: "8px" },
      },
      { context: { dir: "ltr", subject: "acme-chip", target: "::before" }, expected: { left: "8px" } },
    ],
    css: `{ $rtl: true, ":global()": { ${first}, ${second} } }`,
    name: `a key of a ":global()" block and its authored :dir(rtl) form, authored key ${index === 0 ? "last" : "first"}`,
    outputs: both,
  })),
  ...inBothOrders("the same @media key in a pseudo-element key and its authored :dir(rtl) form", [
    `"&::before": { "${media}": { left: "2px" } }`,
    `"&:dir(rtl)::before": { "${media}": { color: "red" } }`,
  ], {
    checks: [
      {
        context: { dir: "rtl", media: true, target: "::before" },
        expected: { color: "red", left: "auto", right: "2px" },
      },
      { context: { dir: "ltr", media: true, target: "::before" }, expected: { left: "2px" } },
    ],
    outputs: both,
  }),
  ...inBothOrders("the same & :global() key in the style and in an authored &:dir(rtl)", [
    `"& :global(.acme-dark)": { left: "2px" }`,
    `"&:dir(rtl)": { "& :global(.acme-dark)": { color: "red" } }`,
  ], {
    checks: [
      {
        context: { ancestors: ["acme-dark"], dir: "rtl" },
        expected: { color: "red", left: "auto", right: "2px" },
      },
      { context: { ancestors: ["acme-dark"], dir: "ltr" }, expected: { left: "2px" } },
    ],
    outputs: semanticOnly,
  }),
  {
    checks: [
      { context: { dir: "rtl", media: true, target: "::before" }, expected: { color: "red", left: "auto", right: "16px" } },
      { context: { dir: "ltr", media: true, target: "::before" }, expected: { left: "16px" } },
    ],
    css: `{ $rtl: true, "&::before": { left: "8px" }, "${media}": { "&::before": { left: "16px" } }, "&:dir(rtl)::before": { color: "red" } }`,
    name: "an @media override between a pseudo-element key and its authored :dir(rtl) form",
    outputs: semanticOnly,
  },
  {
    checks: [{ context: { dir: "rtl" }, expected: { color: "red", left: "3px", right: "8px" } }],
    css: `{ $rtl: true, left: "8px", ":dir(rtl) &": { left: "3px" }, "&:dir(rtl)": { color: "red" } }`,
    name: "an authored :dir(rtl) & before an authored &:dir(rtl)",
    outputs: semanticOnly,
  },
  {
    checks: [{ context: { dir: "rtl", media: true, target: "::before" }, expected: { left: "auto", right: "16px" } }],
    css: `{ $rtl: true, "&::before": { left: "8px", ":dir(rtl) &": { left: "3px" }, "${media}": { left: "16px" } } }`,
    name: "an @media key after an authored :dir(rtl) & inside a pseudo-element key",
    outputs: semanticOnly,
  },
  {
    checks: [
      {
        context: { ancestors: ["acme-dark"], dir: "rtl", hover: true },
        expected: { "padding-left": "0", "padding-right": "12px" },
      },
      { context: { ancestors: ["acme-dark"], dir: "ltr", hover: true }, expected: { "padding-left": "12px" } },
      { context: { ancestors: ["acme-dark"], dir: "ltr" }, expected: { "padding-left": "8px" } },
    ],
    css: `{ $rtl: true, "& :global(.acme-dark)": { paddingLeft: "8px" }, "&:hover": { paddingLeft: "12px" } }`,
    name: "a state key after a & :global() key",
    outputs: semanticOnly,
  },
  {
    checks: [{ context: { ancestors: ["acme-dark"], dir: "rtl" }, expected: { left: "3px", right: "8px" } }],
    css: `{ $rtl: true, "& :global(.acme-dark)": { left: "8px", ":dir(rtl) &": { left: "3px" } } }`,
    name: "an authored :dir(rtl) & inside a & :global() key",
    outputs: semanticOnly,
  },
  {
    checks: [
      { context: { ancestors: ["acme-dark"], dir: "ltr" }, expected: { left: "2px" } },
      { context: { ancestors: ["acme-dark"], dir: "rtl" }, expected: { left: "auto", right: "2px" } },
      { context: { dir: "rtl", hover: true }, expected: { left: "auto", right: "2px" } },
      { context: { dir: "ltr", hover: true }, expected: { left: "2px" } },
    ],
    css: `{ $rtl: true, "&:hover, & :global(.acme-dark)": { left: "2px" } }`,
    name: "a list of a state and a & :global() item",
    outputs: semanticOnly,
  },
  {
    checks: [
      { context: { ancestors: ["acme-dark", "acme-page"], dir: "ltr" }, expected: { left: "1px" } },
      { context: { ancestors: ["acme-dark", "acme-page"], dir: "rtl" }, expected: { left: "auto", right: "1px" } },
    ],
    css: `{ $rtl: true, ".acme-page & :global(.acme-dark)": { left: "1px" } }`,
    name: "text before the & of a & :global() key",
    outputs: both,
  },
  {
    checks: [
      { context: { dir: "rtl", target: "::after" }, expected: { left: "auto", right: "2px" } },
      { context: { dir: "ltr", target: "::after" }, expected: { left: "2px" } },
    ],
    css: `{ $rtl: true, "&::before, &::after": { left: "1px" } }, { "&::before,&::after": { left: "2px" } }`,
    name: "one list of pseudo-elements in two spellings",
    outputs: both,
  },
  {
    checks: [
      { context: { dir: "ltr", hover: true }, expected: { left: "8px" } },
      { context: { dir: "rtl", hover: true }, expected: { left: "auto", right: "8px" } },
    ],
    css: `{ $rtl: true, "&:hover /* like ::before */": { left: "8px" } }`,
    name: "a comment that names a pseudo-element in a key",
    outputs: both,
  },
  {
    checks: [
      { context: { dir: "ltr", target: "::before" }, expected: { left: "8px" } },
      { context: { dir: "rtl", target: "::before" }, expected: { left: "auto", right: "8px" } },
    ],
    css: `{ $rtl: true, "&::before /* a, b */": { left: "8px" } }`,
    name: "a comment with a comma in a pseudo-element key",
    outputs: both,
  },
];

describe("the values $rtl gives in each direction", () => {
  valueCases.forEach((valueCase, index) => {
    for (const output of valueCase.outputs) {
      it(`${valueCase.name}, ${output}`, async () => {
        const { cssText } = await transformStyles(
          `import { css } from "dx-styles";\nexport const root = css(${valueCase.css});\n`,
          join(projectRoot, "test/fixtures/rtl-vectors", `values-${index}.${output}.ts`),
          { dxStyles: { output } },
        );

        for (const { context, expected } of valueCase.checks) {
          expect({ context, values: computedValues(cssText, context) }).toEqual({ context, values: expected });
        }
      });
    }
  });
});

/** The declarations inside each at-rule of the given name, in their order, and how often the at-rule is defined. */
function readAtRuleBlocks(cssText: string, name: string): { declarations: string[]; definitions: number } {
  const declarations: string[] = [];
  let definitions = 0;

  parse(cssText).walkAtRules(name, (atRule) => {
    definitions += 1;
    atRule.walkDecls((declaration) => {
      declarations.push(`${declaration.prop}:${declaration.value}`);
    });
  });

  return { declarations, definitions };
}

describe("at-rules that hold no rules of the element under $rtl", () => {
  for (const [name, css, atRule, declarations] of [
    [
      "@keyframes in a pseudo-element key with an authored &:dir(rtl) form after it",
      `{ $rtl: true, "&::after": { animation: "acme-shimmer 1s", "@keyframes acme-shimmer": { from: { left: "1px" }, to: { left: "10px" } } }, "&:dir(rtl)::after": { color: "red" } }`,
      "keyframes",
      ["left:1px", "left:10px"],
    ],
    [
      "@keyframes in a & :global() key",
      `{ $rtl: true, "& :global(.acme-dark)": { animation: "acme-slide 1s", "@keyframes acme-slide": { from: { left: "0" }, to: { left: "40px" } } } }`,
      "keyframes",
      ["left:0", "left:40px"],
    ],
    [
      "@keyframes at the top level",
      `{ $rtl: true, left: "2px", "@keyframes acme-spin": { from: { left: "1px" } } }`,
      "keyframes",
      ["left:1px"],
    ],
    [
      "@page in a pseudo-element key",
      `{ $rtl: true, "&::after": { "@page": { marginLeft: "10px" }, color: "red" } }`,
      "page",
      ["margin-left:10px"],
    ],
    [
      "@position-try in a pseudo-element key with an authored &:dir(rtl) form after it",
      `{ $rtl: true, "&::after": { positionTryFallbacks: "--acme-fallback", "@position-try --acme-fallback": { left: "1px" } }, "&:dir(rtl)::after": { color: "red" } }`,
      "position-try",
      ["left:1px"],
    ],
  ] as const) {
    for (const output of both) {
      it(`mirrors nothing inside ${name}, ${output}`, async () => {
        const { cssText } = await transformStyles(
          `import { css } from "dx-styles";\nexport const root = css(${css});\n`,
          join(projectRoot, "test/fixtures/rtl-vectors", `at-rule-${atRule}-${name.length}.${output}.ts`),
          { dxStyles: { output } },
        );

        expect(readAtRuleBlocks(cssText, atRule)).toEqual({ declarations: [...declarations], definitions: 1 });
      });
    }
  }

  it("still mirrors the declarations of an at-rule it does not know", async () => {
    const { cssText } = await transformStyles(
      `import { css } from "dx-styles";\nexport const root = css({ $rtl: true, "@supports (display: grid)": { left: "1px" } });\n`,
      join(projectRoot, "test/fixtures/rtl-vectors/at-rule-supports.ts"),
    );

    expect(readRtlDeclarations(cssText, /\.root_[\w-]+/gu)).toEqual([
      "@supports (display: grid) .x:dir(rtl) { left:auto }",
      "@supports (display: grid) .x:dir(rtl) { right:1px }",
    ]);
  });

  it("lets a & :global() key hold @position-try under cascade", async () => {
    const { cssText } = await transformStyles(
      `import { css } from "dx-styles";\nexport const root = css({ $rtl: true, "& :global(.acme-dark)": { positionTryFallbacks: "--acme-fallback", "@position-try --acme-fallback": { left: "1px" } } });\n`,
      join(projectRoot, "test/fixtures/rtl-vectors/at-rule-position-try-cascade.ts"),
      { dxStyles: { cascade: { layer: "acme" } } },
    );

    expect(readAtRuleBlocks(cssText, "position-try")).toEqual({ declarations: ["left:1px"], definitions: 1 });
  });
});

describe("keys with :global(<selector>) in another form keep the 1.x output", () => {
  for (const [name, css, text] of [
    ["&:global(<selector>)", `{ $rtl: true, "&:global(.acme-dark)": { left: "1px" } }`, ".acme-dark {left:1px;}.acme-dark:dir(rtl)  {left:auto;right:1px;}"],
    ["a :global(<selector>) key with a pseudo-element", `{ $rtl: true, ":global(.acme-chip)::before": { left: "8px" } }`, ".acme-chip {left:8px;}.acme-chip {left:auto;right:8px;}"],
  ] as const) {
    it(name, async () => {
      const { cssText } = await transformStyles(
        `import { css } from "dx-styles";\nexport const root = css(${css});\n`,
        join(projectRoot, "test/fixtures/rtl-vectors", `global-1x-${name.length}.ts`),
      );

      expect(cssText).toContain(text);
    });
  }
});
