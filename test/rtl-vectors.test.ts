import { describe, expect, it } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { type AtRule, type Container, parse, type Root, type Rule } from "postcss";

import { errorOf, projectRoot, transformStyles } from "./wyw-transform.ts";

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
  /** Further classes of the element looked at. */
  readonly classes?: readonly string[];
  readonly dir: "ltr" | "rtl";
  readonly hover?: boolean;
  /** Whether every `@media` and `@supports` condition holds. */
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
        ? [context.subject ?? "x", ...(context.classes ?? [])].includes(part.slice(1))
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
 * specificity. Of the rules inside an at-rule only those of `@media` and
 * `@supports` are read, when the context says that their conditions hold.
 * `ownClass` matches the style's own class names, read as `.x`.
 */
function computedValues(
  css: Root | string,
  context: EvaluationContext,
  ownClass: RegExp = OWN_CLASS,
): Record<string, string> {
  const winners = new Map<string, { specificity: number; value: string }>();

  (typeof css === "string" ? parse(css) : css).walkRules((rule: Rule) => {
    for (
      let parent = rule.parent as Container | undefined;
      parent !== undefined && parent.type !== "root";
      parent = parent.parent as Container | undefined
    ) {
      // Only an @media or @supports rule styles the element here; @keyframes frames and the like never do.
      if (
        parent.type !== "atrule" ||
        !["media", "supports"].includes((parent as AtRule).name.toLowerCase()) ||
        context.media !== true
      ) {
        return;
      }
    }

    const specificities = splitSelectorList(rule.selector.replace(ownClass, ".x"))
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

  const inside = (keys: string) =>
    `write the value of ":dir(rtl) &" under "&:dir(rtl)" inside the ${keys} key, in a style that sets $rtl: true itself (a recipe variant does not take it from its base), where it merges with the override of $rtl`;

  for (const { advised, check, fix, name, style } of [
    {
      advised: `{ $rtl: true, paddingLeft: "4px", "&:dir(rtl)": { paddingLeft: "2px" } }`,
      check: {
        context: { dir: "rtl" },
        expected: { "padding-left": "2px", "padding-right": "4px" },
      },
      fix: `write the value of ":dir(rtl) &" under "&:dir(rtl)", where it merges with the override of $rtl`,
      name: "the element",
      style: `{ $rtl: true, paddingLeft: "4px", ":dir(rtl) &": { paddingLeft: "2px" } }`,
    },
    {
      advised: `{ $rtl: true, "&::before": { paddingLeft: "4px", "&:dir(rtl)": { paddingLeft: "2px" } } }`,
      check: {
        context: { dir: "rtl", target: "::before" },
        expected: { "padding-left": "2px", "padding-right": "4px" },
      },
      fix: inside(`"&::before"`),
      name: "a pseudo-element",
      style: `{ $rtl: true, "&::before": { paddingLeft: "4px", ":dir(rtl) &": { paddingLeft: "2px" } } }`,
    },
    {
      advised: `{ $rtl: true, "&:hover": { left: "1px", "&:dir(rtl)": { left: "4px" } } }`,
      check: {
        context: { dir: "rtl", hover: true },
        expected: { left: "4px", right: "1px" },
      },
      fix: inside(`"&:hover"`),
      name: "a state",
      style: `{ $rtl: true, "&:hover": { left: "1px", ":dir(rtl) &": { left: "4px" } } }`,
    },
    {
      advised: `{ $rtl: true, "&:is(:hover, :focus)": { left: "1px", "&:dir(rtl)": { left: "4px" } } }`,
      fix: inside(`"&:is(:hover, :focus)"`),
      name: "a state list in :is()",
      style: `{ $rtl: true, "&:is(:hover, :focus)": { left: "1px", ":dir(rtl) &": { left: "4px" } } }`,
    },
    {
      advised: `{ $rtl: true, ".acme-page &": { left: "1px", "&:dir(rtl)": { left: "4px" } } }`,
      check: {
        context: { ancestors: ["acme-page"], dir: "rtl" },
        expected: { left: "4px", right: "1px" },
      },
      fix: inside(`".acme-page &"`),
      name: "an ancestor key",
      style: `{ $rtl: true, ".acme-page &": { left: "1px", ":dir(rtl) &": { left: "4px" } } }`,
    },
    {
      advised: `{ $rtl: true, "& .acme-icon": { left: "1px", "&:dir(rtl)": { left: "4px" } } }`,
      check: {
        context: { ancestors: ["x"], dir: "rtl", subject: "acme-icon" },
        expected: { left: "4px", right: "1px" },
      },
      fix: inside(`"& .acme-icon"`),
      name: "a child key",
      style: `{ $rtl: true, "& .acme-icon": { left: "1px", ":dir(rtl) &": { left: "4px" } } }`,
    },
    {
      advised: `{ $rtl: true, "${media}": { "&::before": { left: "1px", "&:dir(rtl)": { left: "4px" } } } }`,
      check: {
        context: { dir: "rtl", media: true, target: "::before" },
        expected: { left: "4px", right: "1px" },
      },
      fix: inside(`"${media}" > "&::before"`),
      name: "a pseudo-element in an @media key",
      style: `{ $rtl: true, "${media}": { "&::before": { left: "1px", ":dir(rtl) &": { left: "4px" } } } }`,
    },
  ] satisfies readonly {
    advised: string;
    check?: { context: EvaluationContext; expected: Record<string, string> };
    fix: string;
    name: string;
    style: string;
  }[]) {
    it(`names the key that merges when an authored :dir(rtl) & meets the override of ${name} in the atomic output, and the advised style builds in css() and in a recipe variant`, async () => {
      const fixture = name.replace(/\W+/gu, "-");
      const error = await errorOf(() =>
        transformStyles(
          `import { css } from "dx-styles";\nexport const root = css(${style});\n`,
          join(
            projectRoot,
            "test/fixtures/rtl-vectors",
            `authored-ancestor-atomic-${fixture}.ts`,
          ),
          { dxStyles: { output: "atomic" } },
        ),
      );

      expect(error).toContain(`To fix it, ${fix}.`);

      for (const [kind, source] of [
        [
          "css",
          `import { css } from "dx-styles";\nexport const root = css(${advised});\n`,
        ],
        [
          "recipe",
          `import { recipe } from "dx-styles";\nexport const chip = recipe({ base: {}, variants: { tone: { on: ${advised} } }, defaultVariants: { tone: "on" } });\n`,
        ],
      ] as const) {
        const { cssText } = await transformStyles(
          source,
          join(
            projectRoot,
            "test/fixtures/rtl-vectors",
            `authored-ancestor-atomic-${fixture}-advised-${kind}.ts`,
          ),
          { dxStyles: { output: "atomic" } },
        );

        if (check !== undefined) {
          expect({
            kind,
            values: computedValues(cssText, check.context),
          }).toEqual({ kind, values: check.expected });
        }
      }
    });
  }

  for (const [name, style] of [
    [
      "another property",
      `{ $rtl: true, left: "1px", ":dir(rtl) &": { insetInlineStart: "4px" } }`,
    ],
    [
      "another at-rule",
      `{ $rtl: true, "@media (min-width: 0px)": { left: "1px" }, "@media (min-width: 1px)": { ":dir(rtl) &": { left: "4px" } } }`,
    ],
  ] as const) {
    it(`does not name the key that merges for ${name}`, async () => {
      const error = await errorOf(() =>
        transformStyles(
          `import { css } from "dx-styles";\nexport const root = css(${style});\n`,
          join(
            projectRoot,
            "test/fixtures/rtl-vectors",
            `authored-ancestor-atomic-${name.replace(" ", "-")}.ts`,
          ),
          { dxStyles: { output: "atomic" } },
        ),
      );

      expect(error).toContain("dx-styles atomic output:");
      expect(error).not.toContain("where it merges with the override of $rtl");
    });
  }

  it("builds an authored :dir(rtl) & of a child key that gives the value the override gives, atomic", async () => {
    const { cssText } = await transformStyles(
      `import { css } from "dx-styles";\nexport const root = css({ $rtl: true, "& .acme-icon": { left: "1px", ":dir(rtl) &": { left: "auto" } } });\n`,
      join(
        projectRoot,
        "test/fixtures/rtl-vectors/authored-ancestor-child-same-value.ts",
      ),
      { dxStyles: { output: "atomic" } },
    );

    expect(
      computedValues(cssText, {
        ancestors: ["x"],
        dir: "rtl",
        subject: "acme-icon",
      }),
    ).toEqual({ left: "auto", right: "1px" });
  });

  it("leaves an authored &:dir(rtl) inside a pseudo-element key alone in a style without $rtl", async () => {
    const { cssText } = await transformStyles(
      `import { css } from "dx-styles";\nexport const root = css({ "&::before": { left: "1px", "&:dir(rtl)": { left: "4px" } } });\n`,
      join(projectRoot, "test/fixtures/rtl-vectors/authored-element-no-rtl.ts"),
    );

    expect(cssText).toMatch(
      /^\.root_[\w-]+::before\{left:1px;\}\.root_[\w-]+::before:dir\(rtl\)\{left:4px;\}\s*$/u,
    );
  });

  for (const key of ["&::before", "& :global(.acme-dark)"]) {
    it(`keeps the override in the same anonymous @layer below a ${key} key`, async () => {
      const { cssText } = await transformStyles(
        `import { css } from "dx-styles";\nexport const root = css({ $rtl: true, "${key}": { "@layer": { left: "8px" } } });\n`,
        join(
          projectRoot,
          "test/fixtures/rtl-vectors",
          `anonymous-layer-${key.replace(/\W+/gu, "-")}.ts`,
        ),
      );

      expect(cssText.match(/@layer\s*\{/gu)).toHaveLength(1);
      expect(cssText).toMatch(
        /@layer\s*\{[^@]*left:8px;[^@]*left:auto;right:8px;\}\}/u,
      );
    });
  }

  it('writes no page-wide rule for a key of a ":global()" block that starts with &', async () => {
    const { cssText } = await transformStyles(
      `import { css } from "dx-styles";\nexport const root = css({ $rtl: true, ":global()": { "&.acme-chip": { left: "1px" } } });\n`,
      join(projectRoot, "test/fixtures/rtl-vectors/global-block-ampersand.ts"),
    );

    expect(cssText).not.toContain(":dir(rtl)");
  });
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
  {
    checks: [
      {
        context: { dir: "rtl", media: true, target: "::before" },
        expected: { color: "red", left: "auto", right: "8px" },
      },
      {
        context: { dir: "ltr", media: true, target: "::before" },
        expected: { left: "8px" },
      },
    ],
    css: `{ $rtl: true, "&:dir(rtl)::before": { color: "red" }, "${media}": { "&::before": { left: "16px" } }, "&::before": { left: "8px" } }`,
    name: "an @media key between an authored &:dir(rtl)::before and its key",
    outputs: semanticOnly,
  },
  {
    checks: [
      {
        context: {
          classes: ["f"],
          dir: "rtl",
          hover: true,
          target: "::before",
        },
        expected: { color: "red", left: "auto", right: "5px" },
      },
      {
        context: {
          classes: ["f"],
          dir: "ltr",
          hover: true,
          target: "::before",
        },
        expected: { left: "5px" },
      },
    ],
    css: `{ $rtl: true, "&:hover:dir(rtl)::before": { color: "red" }, "&.f::before": { left: "6px" }, "&:hover::before": { left: "5px" } }`,
    name: "a second state between an authored &:hover:dir(rtl)::before and its key",
    outputs: semanticOnly,
  },
  ...[`"&::before, &::after"`, `"&:before"`].map(
    (between): ValueCase => ({
      checks: [
        {
          context: { dir: "rtl", target: "::before" },
          expected: { color: "red", left: "auto", right: "3px" },
        },
        {
          context: { dir: "ltr", target: "::before" },
          expected: { left: "3px" },
        },
      ],
      css: `{ $rtl: true, "&:dir(rtl)::before": { color: "red" }, ${between}: { left: "6px" }, "&::before": { left: "3px" } }`,
      name: `${between} between an authored &:dir(rtl)::before and its key`,
      outputs: semanticOnly,
    }),
  ),
  {
    checks: [
      {
        context: { classes: ["f"], dir: "rtl", hover: true },
        expected: { "padding-left": "0", "padding-right": "3px" },
      },
      {
        context: { classes: ["f"], dir: "ltr", hover: true },
        expected: { "padding-left": "3px" },
      },
    ],
    css: `{ $rtl: true, "&:hover:dir(rtl)": { paddingLeft: "1px" }, "& :global(.acme-dark), &:hover": { "&.f": { paddingLeft: "3px" } } }`,
    name: "a list with a & :global() item after an authored &:hover:dir(rtl)",
    outputs: semanticOnly,
  },
  {
    checks: [
      {
        context: { dir: "rtl", subject: "acme-chip" },
        expected: { left: "3px", right: "1px" },
      },
      {
        context: { dir: "ltr", subject: "acme-chip" },
        expected: { left: "1px" },
      },
    ],
    css: `{ $rtl: true, "&:global(.acme-chip)": { left: "1px", ":dir(rtl) &": { left: "3px" } } }`,
    name: "an authored :dir(rtl) & inside a &:global() key",
    outputs: semanticOnly,
  },
  {
    checks: [
      {
        context: { dir: "rtl", subject: "acme-chip" },
        expected: { left: "auto", right: "1px" },
      },
      {
        context: { dir: "ltr", subject: "acme-chip" },
        expected: { left: "1px" },
      },
    ],
    css: `{ $rtl: true, "&::before": { ":global()": { ".acme-chip": { left: "1px" } } } }`,
    name: "a :global() block below a pseudo-element key",
    outputs: both,
  },
  {
    checks: [
      {
        context: { dir: "rtl", subject: "acme-chip" },
        expected: { left: "3px", right: "8px" },
      },
      {
        context: { dir: "ltr", subject: "acme-chip" },
        expected: { left: "8px" },
      },
    ],
    css: `{ $rtl: true, ":global()": { ".acme-chip": { left: "8px", ":dir(rtl) &": { left: "3px" } } } }`,
    name: "an authored :dir(rtl) & inside a key of a :global() block",
    outputs: both,
  },
  {
    checks: [
      { context: { dir: "rtl" }, expected: { left: "3px", right: "8px" } },
      { context: { dir: "ltr" }, expected: { left: "8px" } },
    ],
    css: `{ $rtl: true, left: "8px", "&:dir(rtl), &:dir(rtl)::before": { left: "3px" } }`,
    name: "an authored list of &:dir(rtl) and &:dir(rtl)::before",
    outputs: semanticOnly,
  },
  ...inBothOrders(
    "the author's left in &:dir(rtl)",
    [`left: "8px"`, `"&:dir(rtl)": { left: "3px" }`],
    {
      checks: [
        { context: { dir: "rtl" }, expected: { left: "3px", right: "8px" } },
        { context: { dir: "ltr" }, expected: { left: "8px" } },
      ],
      outputs: semanticOnly,
    },
  ),
  ...inBothOrders(
    "the author's left in &:dir(rtl) beside an @media key",
    [
      `left: "8px", "${media}": { left: "16px" }`,
      `"&:dir(rtl)": { left: "3px" }`,
    ],
    {
      checks: [
        { context: { dir: "rtl" }, expected: { left: "3px", right: "8px" } },
        { context: { dir: "ltr", media: true }, expected: { left: "16px" } },
      ],
      outputs: semanticOnly,
    },
  ),
  ...inBothOrders(
    "the author's left in an @media key of &:dir(rtl)",
    [`left: "8px"`, `"&:dir(rtl)": { "${media}": { left: "3px" } }`],
    {
      checks: [
        {
          context: { dir: "rtl", media: true },
          expected: { left: "3px", right: "8px" },
        },
        { context: { dir: "rtl" }, expected: { left: "auto", right: "8px" } },
        { context: { dir: "ltr", media: true }, expected: { left: "8px" } },
      ],
      outputs: semanticOnly,
    },
  ),
  {
    checks: [
      {
        context: { dir: "rtl", media: true },
        expected: { color: "red", "margin-left": "16px", "margin-right": "0" },
      },
      {
        context: { dir: "ltr", media: true },
        expected: { "margin-left": "0", "margin-right": "16px" },
      },
    ],
    css: `{ $rtl: true, marginRight: "16px", "&:dir(rtl)": { color: "red" }, "${media}": { marginLeft: "0" } }`,
    name: "an @media key after an authored &:dir(rtl) that sets no mirrored property",
    outputs: semanticOnly,
  },
  {
    checks: [
      {
        context: { dir: "rtl", media: true, target: "::before" },
        expected: { color: "red", left: "auto", right: "16px" },
      },
    ],
    css: `{ $rtl: true, "&:dir(rtl)::before": { color: "red" }, "&::before": { left: "8px", ":dir(rtl) &": { left: "3px" }, "${media}": { left: "16px" } } }`,
    name: "an authored &:dir(rtl)::before before a pseudo-element key with an authored :dir(rtl) & and an @media key",
    outputs: semanticOnly,
  },
  {
    checks: [
      {
        context: { dir: "rtl", media: true, target: "::before" },
        expected: { left: "auto", right: "16px" },
      },
      {
        context: { dir: "ltr", media: true, target: "::before" },
        expected: { left: "16px" },
      },
    ],
    css: `{ $rtl: true, "&::before": { "@media (min-width: 0px)": { left: "2px", ":dir(rtl) &": { left: "3px" } }, "${media}": { left: "16px" } } }`,
    name: "an @media key after an @media key with an authored :dir(rtl) &, below a pseudo-element key",
    outputs: semanticOnly,
  },
  {
    checks: [
      {
        context: { dir: "rtl", media: true, target: "::before" },
        expected: { left: "5px", right: "16px" },
      },
      {
        context: { dir: "ltr", media: true, target: "::before" },
        expected: { left: "16px" },
      },
    ],
    css: `{ $rtl: true, "&::before": { "@media (min-width: 0px)": { left: "2px", ":dir(rtl) &": { left: "3px" } }, "${media}": { left: "16px", ":dir(rtl) &": { left: "5px" } } } }`,
    name: "two @media keys with an authored :dir(rtl) & each, below a pseudo-element key",
    outputs: semanticOnly,
  },
  {
    checks: [
      {
        context: { dir: "rtl", media: true, target: "::before" },
        expected: { left: "5px", right: "16px" },
      },
      {
        context: { dir: "rtl", target: "::before" },
        expected: { left: "3px", right: "8px" },
      },
      {
        context: { dir: "ltr", media: true, target: "::before" },
        expected: { left: "16px" },
      },
    ],
    css: `{ $rtl: true, "&::before": { left: "8px", ":dir(rtl) &": { left: "3px" }, "${media}": { left: "16px", ":dir(rtl) &": { left: "5px" } } } }`,
    name: "an authored :dir(rtl) & inside an @media key after another one, below a pseudo-element key",
    outputs: semanticOnly,
  },
  {
    checks: [
      {
        context: { ancestors: ["acme-dark"], dir: "rtl", media: true },
        expected: { left: "5px", right: "16px" },
      },
      {
        context: { ancestors: ["acme-dark"], dir: "ltr", media: true },
        expected: { left: "16px" },
      },
    ],
    css: `{ $rtl: true, "& :global(.acme-dark)": { left: "8px", ":dir(rtl) &": { left: "3px" }, "${media}": { left: "16px", ":dir(rtl) &": { left: "5px" } } } }`,
    name: "an authored :dir(rtl) & inside an @media key after another one, below a & :global() key",
    outputs: semanticOnly,
  },
  {
    checks: [
      {
        context: { dir: "ltr", media: true, target: "::before" },
        expected: { left: "3px" },
      },
      {
        context: { dir: "rtl", media: true, target: "::before" },
        expected: { left: "auto", right: "3px" },
      },
      {
        context: { dir: "rtl", target: "::before" },
        expected: { left: "5px", right: "2px" },
      },
    ],
    css: `{ $rtl: true, "&::before": { ":dir(rtl) &": { left: "5px" }, "${media}": { left: "3px" }, "&:hover": { left: "4px" }, left: "2px" } }`,
    name: "declarations written after an authored :dir(rtl) & and an @media key, below a pseudo-element key",
    outputs: semanticOnly,
  },
  ...inBothOrders(
    "two authored rules of one selector, beside a pseudo-element key and inside it, the later one wins",
    [
      `"&:dir(rtl)::before": { left: "2px" }`,
      `"&::before": { "&:dir(rtl)": { left: "3px" } }`,
    ],
    {
      checks: [],
      outputs: both,
    },
  ).map(
    (valueCase, index): ValueCase => ({
      ...valueCase,
      checks: [
        {
          context: { dir: "rtl", target: "::before" },
          expected: { left: index === 0 ? "3px" : "2px" },
        },
      ],
    }),
  ),
  ...inBothOrders(
    "an authored &:dir(rtl)::before beside its key, the later one wins",
    [`"&::before": { left: "8px" }`, `"&:dir(rtl)::before": { left: "3px" }`],
    {
      checks: [],
      outputs: semanticOnly,
    },
  ).map(
    (valueCase, index): ValueCase => ({
      ...valueCase,
      checks: [
        {
          context: { dir: "rtl", target: "::before" },
          expected:
            index === 0
              ? { left: "3px", right: "8px" }
              : { left: "auto", right: "8px" },
        },
      ],
    }),
  ),

  {
    checks: [
      {
        context: { dir: "rtl", media: true, target: "::after" },
        expected: { "margin-left": "0", "margin-right": "8px" },
      },
      {
        context: { dir: "ltr", media: true, target: "::after" },
        expected: { "margin-left": "8px", "margin-right": "0" },
      },
    ],
    css: `{ $rtl: true, "&::after": { marginLeft: "8px", "${media}": { marginRight: "0" } } }`,
    name: "the other side inside an @media key, below a pseudo-element key",
    outputs: semanticOnly,
  },
  {
    checks: [
      {
        context: { ancestors: ["acme-dark"], dir: "rtl", media: true },
        expected: { left: "auto", right: "8px" },
      },
      {
        context: { ancestors: ["acme-dark"], dir: "ltr", media: true },
        expected: { left: "8px", right: "0" },
      },
    ],
    css: `{ $rtl: true, "& :global(.acme-dark)": { left: "8px", "${media}": { right: "0" } } }`,
    name: "the other side inside an @media key, below a & :global() key",
    outputs: semanticOnly,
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

/** A seeded generator of random numbers in [0, 1). */
function seededRandom(seed: number): () => number {
  let state = seed >>> 0;

  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Random styles with `$rtl` whose keys are of the kinds that 1.7.1 already
 * mirrors right on a page with one direction. `N` in a key is the number of the
 * style, so that the classes of two styles never meet.
 */
function generateStyles(
  seed: number,
  count: number,
): Record<string, unknown>[] {
  const random = seededRandom(seed);
  const pick = <T>(items: readonly T[]): T =>
    items[Math.floor(random() * items.length)];
  const atRules: Record<string, string> = {
    M: "@media (min-width: 600px)",
    M2: "@media (min-width: 900px)",
    S: "@supports (display: grid)",
  };
  const profiles = [
    {
      ancestor: [] as string[],
      sub: ["&.h", "&.f", "M", "M2", "S", ".pN &"],
      top: [
        "&::before",
        "&::after",
        "&::before, &::after",
        "&.h",
        "&.f",
        ".pN &",
        "& .c",
        "& .c::before",
        "&.h::before",
        "M",
        "M2",
        "S",
      ],
    },
    {
      ancestor: [":dir(rtl) &"],
      sub: ["&.h", "M", "M2", "S"],
      top: [
        "&::before",
        "&::after",
        "&.h",
        ".pN &",
        "& .c",
        "& .c::before",
        "&.h::before",
        "M",
        "M2",
        "S",
      ],
    },
    {
      ancestor: [":dir(rtl) &"],
      sub: ["&.h", "&::before", "M", "M2"],
      top: [
        "& :global(.dN)",
        "&.h, & :global(.dN)",
        ".pN & :global(.dN)",
        "&::before",
        "&.h",
        "M",
      ],
    },
    {
      ancestor: [":dir(rtl) &"],
      sub: ["M", "M2"],
      top: [
        "&:global(.eN)",
        ":global(.eN)::before",
        "&.h, &:global(.eN)",
        "M",
        "&.h",
      ],
    },
  ];
  const properties = [
    "left",
    "left",
    "right",
    "paddingLeft",
    "paddingRight",
    "marginLeft",
    "marginRight",
    "textAlign",
    "color",
  ];
  let value = 1;

  const declaration = (): [string, number | string] => {
    const property = pick(properties);
    value = (value % 900) + 1;
    return [
      property,
      property === "color"
        ? `rgb(${value % 250}, 1, 1)`
        : property === "textAlign"
          ? pick(["left", "right", "center"])
          : value,
    ];
  };

  const level = (
    profile: (typeof profiles)[number],
    depth: number,
    n: number,
    inPseudo: boolean,
  ) => {
    const entries: [string, unknown][] = [];
    const seen = new Set<string>();
    const total = 1 + Math.floor(random() * (depth === 0 ? 4 : 3));

    for (let index = 0; index < total; index += 1) {
      if (depth >= 3 || random() >= (depth === 0 ? 0.65 : 0.4)) {
        const [property, declared] = declaration();
        if (!seen.has(property)) {
          seen.add(property);
          entries.push([property, declared]);
        }
        continue;
      }

      let key =
        profile.ancestor.length > 0 && random() < (depth === 0 ? 0.15 : 0.4)
          ? pick(profile.ancestor)
          : pick(depth === 0 ? profile.top : profile.sub);
      if (inPseudo && (key.includes("::") || key.includes("&.")))
        key = pick(["M", "M2", "S"]);
      key = (atRules[key] ?? key).replaceAll("N", String(n));
      if (seen.has(key)) continue;
      seen.add(key);

      if (key.includes(":dir(")) {
        entries.push([
          key,
          Object.fromEntries([
            declaration(),
            ...(random() < 0.5 ? [declaration()] : []),
          ]),
        ]);
        continue;
      }

      entries.push([
        key,
        level(profile, depth + 1, n, inPseudo || key.includes("::")),
      ]);
    }

    return Object.fromEntries(entries);
  };

  return Array.from({ length: count }, (_, n) => ({
    $rtl: true,
    ...level(profiles[n % profiles.length], 0, n, false),
  }));
}

/** The contexts of the elements a generated style `n` can reach. */
function generatedContexts(n: number): EvaluationContext[] {
  const contexts: EvaluationContext[] = [];
  const ancestorSets = [[], [`p${n}`], [`d${n}`], [`p${n}`, `d${n}`]];

  for (const dir of ["ltr", "rtl"] as const) {
    for (const media of [false, true]) {
      for (const ancestors of ancestorSets) {
        for (const classes of [[], ["h"], ["h", "f"]]) {
          for (const target of [undefined, "::before", "::after"] as const) {
            contexts.push({
              ancestors,
              classes,
              dir,
              media,
              ...(target === undefined ? {} : { target }),
            });
          }
          for (const target of [undefined, "::before"] as const) {
            contexts.push({
              ancestors: [...ancestors, "x", ...classes],
              dir,
              media,
              subject: "c",
              ...(target === undefined ? {} : { target }),
            });
          }
        }
        contexts.push({ ancestors, dir, media, subject: `e${n}` });
      }
    }
  }

  return contexts;
}

/** The computed values of each generated style in each of its contexts, built with `source` as the import. */
async function generatedValues(
  styles: readonly Record<string, unknown>[],
  source: string,
  chunk: number,
) {
  const values: string[][] = [];
  const size = 25;

  for (let start = 0; start < styles.length; start += size) {
    const part = styles.slice(start, start + size);
    const { cssText } = await transformStyles(
      `import { css } from "${source}";\n${part.map((style, index) => `export const s${start + index} = css(${JSON.stringify(style)});`).join("\n")}\n`,
      join(
        projectRoot,
        "test/fixtures/rtl-vectors",
        `generated-${chunk}-${start}.ts`,
      ),
    );
    const root = parse(cssText);

    part.forEach((_, index) => {
      const n = start + index;
      const own = new RegExp(`\\.(?:s${n}_[\\w-]+|[pde]${n}(?![\\w-]))`, "u");
      const rules = root.clone();
      rules.walkRules((rule) => {
        if (!own.test(rule.selector)) rule.remove();
      });
      values.push(
        generatedContexts(n).map((context) =>
          JSON.stringify(
            Object.entries(
              computedValues(
                rules,
                context,
                new RegExp(`\\.s${n}_[\\w-]+`, "gu"),
              ),
            ).sort(),
          ),
        ),
      );
    });
  }

  return values;
}

describe("$rtl against 1.7.1 on random styles", () => {
  it("gives every element of a page with one direction the values of 1.7.1", async () => {
    const styles = generateStyles(20261222, 400);
    const [branch, published] = [
      await generatedValues(styles, "dx-styles", 0),
      await generatedValues(styles, "dx-styles-1x", 1),
    ];
    const differing = styles
      .map((style, n) => ({ n, style }))
      .filter(({ n }) =>
        branch[n].some((values, i) => values !== published[n][i]),
      )
      .map(({ n, style }) => {
        const contexts = generatedContexts(n);
        const index = contexts.findIndex(
          (_, i) => branch[n][i] !== published[n][i],
        );
        return {
          branch: branch[n][index],
          context: contexts[index],
          published: published[n][index],
          style,
        };
      });

    expect(differing.slice(0, 3)).toEqual([]);
    for (const values of [branch, published]) {
      expect(
        values.flat().filter((computed) => computed.includes('"right"')).length,
      ).toBeGreaterThan(1000);
    }
  }, 120_000);
});
