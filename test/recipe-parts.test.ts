import { describe, expect, it } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import {
  buildExpression,
  buildModule,
  itFails,
  runExpression,
  runtimeEntries,
} from "./in-every-entry";
import { projectRoot, type StyleTransformOptions } from "./wyw-transform";

/**
 * `recipe({ part })` and `slotRecipe({ parts })`: the class of each part stands first in
 * what the recipe returns, and a wrong `part`, `parts` or `slots` gives one message in
 * every entry. The block is `acmeSelect` of `in-every-entry.ts`.
 *
 * Needs the compiled processors and `dist/`: run `bun run build:wyw` and
 * `bun run build:js` first.
 */

type Definition = Readonly<Record<string, unknown>> & {
  readonly baseClassName?: string;
  readonly baseClassNames: Readonly<Record<string, string>>;
};

/** The definition in the `export const value = createRuntimeRecipe(…)` that the build wrote. */
function readDefinition(code: string): Definition {
  const text = /createRuntime(?:Slot)?Recipe\((?<text>\{[^]*\})\);?\s*$/u.exec(code)?.groups?.text;
  expect(text, code).toBeDefined();
  // eslint-disable-next-line @typescript-eslint/no-implied-eval -- the build wrote this literal
  return (new Function(`return ${text};`) as () => Definition)();
}

/** Builds a recipe. Its generated classes depend only on what the recipe holds. */
async function build(expression: string, dxStyles: StyleTransformOptions["dxStyles"] = {}) {
  const { code, cssText } = await buildExpression(expression, {
    classNameSlug: "[title]",
    dxStyles,
  });
  return { cssText: cssText.trim(), definition: readDefinition(code) };
}

const outputs: readonly NonNullable<StyleTransformOptions["dxStyles"]>[] = [
  { output: "semantic" },
  { minifyClassNames: true, output: "semantic" },
  { output: "atomic" },
  { minifyClassNames: true, output: "atomic" },
  { cascade: { layer: "acme" }, output: "semantic" },
];

describe("a slot recipe over a block", () => {
  const recipeWith = (slots: string) => `slotRecipe({
    ${slots},
    base: { trigger: { color: "red" }, fade: { opacity: 0 } },
    variants: { size: { sm: { trigger: { gap: 1 }, note: { gap: 2 } }, md: {} } },
    compoundVariants: [{ size: "sm", css: { fade: { gap: 3 }, label: { gap: 4 } } }],
    defaultVariants: { size: "sm" },
  })`;

  for (const dxStyles of outputs) {
    it(`puts the class of each part before the others, with ${JSON.stringify(dxStyles)}`, async () => {
      const { cssText, definition } = await build(
        recipeWith('parts: acmeSelect, slots: ["fade"]'),
        dxStyles,
      );
      // The same recipe with the names of the parts as slots.
      const plain = await build(
        recipeWith('slots: ["root", "trigger", "note", "label", "fade"]'),
        dxStyles,
      );
      const { fade, trigger } = plain.definition.baseClassNames;

      expect(trigger).not.toBe("");
      expect(definition).toStrictEqual({
        ...plain.definition,
        baseClassNames: {
          fade,
          label: "AcmeLabel",
          note: "acme-select__note",
          root: "acme-select",
          trigger: `acme-select__trigger ${trigger}`,
        },
      });
      expect(cssText).toBe(plain.cssText);
    });
  }

  it("needs no slots of its own, and takes a spread of the block", async () => {
    for (const parts of ["acmeSelect", "{ ...acmeSelect }"]) {
      const { cssText, definition } = await build(
        `slotRecipe({ parts: ${parts}, slots: undefined })`,
      );

      expect(cssText).toBe("");
      expect(definition).toMatchObject({
        baseClassNames: {
          label: "AcmeLabel",
          note: "acme-select__note",
          root: "acme-select",
          trigger: "acme-select__trigger",
        },
        slots: ["root", "trigger", "note", "label"],
      });
    }
  });
});

describe("a recipe of one part", () => {
  const badge = 'extendParts(acmeSelect, { northwindBadge: { className: "northwind-badge" } })';

  for (const dxStyles of outputs) {
    it(`puts the class of the part before the others, with ${JSON.stringify(dxStyles)}`, async () => {
      const rest = 'base: { color: "red" }, variants: { size: { sm: { gap: 1 } } }';
      const { cssText, definition } = await build(
        `recipe({ part: acmeSelect.trigger, ${rest} })`,
        dxStyles,
      );
      const plain = await build(`recipe({ ${rest} })`, dxStyles);

      expect(plain.definition.baseClassName).toBeDefined();
      expect(definition).toStrictEqual({
        ...plain.definition,
        baseClassName: `acme-select__trigger ${plain.definition.baseClassName}`,
      });
      expect(cssText).toBe(plain.cssText);
    });
  }

  it("has the class alone without a base, and no CSS", async () => {
    expect(await build("recipe({ part: acmeSelect.label })")).toMatchObject({
      cssText: "",
      definition: { baseClassName: "AcmeLabel" },
    });
    expect(await build("recipe({ part: acmeSelect.label, base: {} })")).toMatchObject({
      cssText: "",
      definition: { baseClassName: "AcmeLabel value__base" },
    });
  });

  it("takes a part that an extension adds", async () => {
    const { definition } = await build(`recipe({ part: ${badge}.northwindBadge })`);

    expect(definition.baseClassName).toBe("northwind-badge");
  });
});

it("a class of a part stands once where a style brings it too", async () => {
  const handle = 'createStyleHandle("acme-chip acme-select__trigger")';
  const one = await build(`recipe({ part: acmeSelect.trigger, base: ${handle} })`);
  const all = await build(`slotRecipe({ parts: acmeSelect, base: { trigger: ${handle} } })`);

  expect(one.definition.baseClassName).toBe("acme-select__trigger acme-chip");
  expect(all.definition.baseClassNames.trigger).toBe("acme-select__trigger acme-chip");
});

describe("a recipe over parts of another module", () => {
  const acmeSelect = runExpression("acmeSelect", runtimeEntries[0][1]);
  const files = {
    "../select.ts": `import { defineParts } from "dx-styles";
export const select = defineParts("acme-select", { root: {}, trigger: { states: ["open"] } }, { states: { open: true } });`,
    "acme/index.js": `export const select = ${JSON.stringify(acmeSelect)};`,
    "acme/package.json": '{ "name": "acme", "type": "module", "exports": "./index.js" }',
  };

  for (const strategy of ["static", "hybrid"] as const) {
    for (const from of ["acme", "./select"]) {
      it(`reads them from ${from}, with ${strategy}`, async () => {
        for (const [call, classes] of [
          [
            "slotRecipe({ parts: select, base: { trigger: { [select.trigger.is.open]: { gap: 1 } } } })",
            {
              baseClassNames: {
                root: "acme-select",
                trigger: "acme-select__trigger value__trigger",
              },
            },
          ],
          [
            "recipe({ part: select.trigger, base: { [select.trigger.is.open]: { gap: 1 } } })",
            { baseClassName: "acme-select__trigger value__base" },
          ],
        ] as const) {
          const { code, cssText } = await buildModule(
            `import { ${call.slice(0, call.indexOf("("))} } from "dx-styles";
import { select } from "${from}";
export const value = ${call};`,
            strategy,
            files,
            { classNameSlug: "[title]" },
          );

          expect(readDefinition(code)).toMatchObject(classes);
          expect(cssText).toContain("{gap:1px;}");
          // The page does not load the block for its classes.
          expect(code).not.toContain(`"${from}"`);
        }
      });
    }
  }
});

/** The code blocks of the guide: the first one under a heading, or the first of the page. */
function readGuide(heading = ""): string {
  const guide = readFileSync(join(projectRoot, "docs/parts.md"), "utf8");
  return /```ts\n(?<code>[^]*?)```/u.exec(guide.slice(guide.indexOf(heading)))?.groups?.code ?? "";
}

describe("the slot recipe of the guide", () => {
  for (const strategy of ["static", "hybrid"] as const) {
    for (const output of ["semantic", "atomic"] as const) {
      it(`builds with ${strategy} and the ${output} output`, async () => {
        const { code, cssText } = await buildModule(
          readGuide("## Recipes over parts"),
          strategy,
          { "../parts.ts": readGuide() },
          { classNameSlug: "[title]", dxStyles: { output } },
        );
        const { baseClassNames } = readDefinition(code);
        const firstClasses = Object.entries(baseClassNames).map(([slot, className]) => [
          slot,
          className.split(" ")[0],
        ]);

        expect(baseClassNames.itemIndicator).toBe("acme-select__item-indicator");
        expect(Object.fromEntries(firstClasses)).toEqual({
          itemIndicator: "acme-select__item-indicator",
          popup: "acme-select__popup",
          root: "acme-select",
          scrollFade: "selectStyles__scrollFade",
        });
        expect(cssText).toMatch(/\[data-state="open"\][^{}]*\{opacity:1;\}/u);
      });
    }
  }
});

describe("a block that another version has built", () => {
  const passes = {
    "a field of the declaration of a part":
      '{ ...acmeSelect, $block: { ...acmeSelect.$block, parts: { ...acmeSelect.$block.parts, note: { slot: "x" } } } }',
    "a form of a state":
      '{ ...acmeSelect, $block: { ...acmeSelect.$block, states: { density: { values: ["a"], fallback: "a" } } } }',
    "the mark of an internal block":
      "{ ...acmeSelect, $block: { ...acmeSelect.$block, internal: true } }",
  };

  for (const [label, block] of Object.entries(passes)) {
    it(`may have ${label}, which a recipe does not read`, async () => {
      const { definition } = await build(`slotRecipe({ parts: ${block} })`);

      expect(definition.baseClassNames.note).toBe("acme-select__note");
    });
  }

  const unknown =
    "which this version of dx-styles does not know. Another version built it: update dx-styles, or build both packages with one version.";

  itFails(
    "slotRecipe({ parts: { ...acmeSelect, $block: { ...acmeSelect.$block, version: 2 } } })",
    `dx-styles slotRecipe() key "parts" holds a block with version 2, ${unknown}`,
  );
  itFails(
    "slotRecipe({ parts: { ...acmeSelect, $block: { ...acmeSelect.$block, later: 1 } } })",
    `dx-styles slotRecipe() key "parts" holds a block with the field "later", ${unknown}`,
  );
  itFails(
    'slotRecipe({ parts: { ...acmeSelect, note: { ...acmeSelect.note, kind: "dx-styles/host-part" } } })',
    `dx-styles slotRecipe() key "parts" holds the part "note" with the kind "dx-styles/host-part", ${unknown}`,
  );
  itFails(
    "slotRecipe({ parts: { ...acmeSelect, note: { ...acmeSelect.note, later: 1 } } })",
    `dx-styles slotRecipe() key "parts" holds the part "note" with the field "later", ${unknown}`,
  );
  itFails(
    'recipe({ part: { ...acmeSelect.note, kind: "dx-styles/host-part" } })',
    `dx-styles recipe() key "part" holds a part handle with the kind "dx-styles/host-part", ${unknown}`,
  );
  itFails(
    "recipe({ part: { ...acmeSelect.note, version: 2 } })",
    `dx-styles recipe() key "part" holds a part handle with version 2, ${unknown}`,
  );
  itFails(
    "recipe({ part: { ...acmeSelect.note, later: 1 } })",
    `dx-styles recipe() key "part" holds a part handle with the field "later", ${unknown}`,
  );
  itFails(
    "recipe({ part: { ...acmeSelect.note, className: undefined } })",
    `dx-styles recipe() key "part" holds a part handle with the class undefined, ${unknown}`,
  );
});

describe("a wrong part", () => {
  for (const [part, value] of [
    ["acmeSelect", "an object"],
    ["acmeSelect.trigger.className", '"acme-select__trigger"'],
    ["acmeSelect.triger", "undefined"],
    ['createStyleHandle("acme-select__trigger")', "an object"],
    ["null", "null"],
  ]) {
    itFails(
      `recipe({ part: ${part}, base: { color: "red" } })`,
      `dx-styles recipe() key "part" holds ${value}, which is not a part handle. Write a part, such as select.trigger.`,
    );
  }

  itFails(
    "recipe({ parts: acmeSelect })",
    'dx-styles recipe() has an unknown key "parts". Known keys: part, base, variants, compoundVariants, defaultVariants, variantAttributes. Remove or correct the key.',
  );
});

describe("wrong parts", () => {
  const menu = 'defineParts("acme-menu", { root: {}, trigger: {} })';
  const differs = (key: string, block = "acme-select") =>
    `dx-styles slotRecipe() key "parts" differs from the block "${block}" at "${key}". Pass the result of defineParts() as it is.`;

  for (const [parts, value] of [
    ["acmeSelect.trigger", "an object"],
    ["{ trigger: acmeSelect.trigger }", "an object"],
    ["acmeSelect.parts", "undefined"],
    ['"acme-select"', '"acme-select"'],
  ]) {
    itFails(
      `slotRecipe({ parts: ${parts}, slots: ["fade"] })`,
      `dx-styles slotRecipe() key "parts" is ${value}. Pass a block, the result of defineParts().`,
    );
  }

  itFails(`slotRecipe({ parts: { ...acmeSelect, trigger: ${menu}.trigger } })`, differs("trigger"));
  itFails("slotRecipe({ parts: { ...acmeSelect, trigger: acmeSelect.note } })", differs("trigger"));
  itFails(`slotRecipe({ parts: { ...acmeSelect, own: ${menu}.trigger } })`, differs("own"));
  itFails(`slotRecipe({ parts: { ...acmeSelect, ...${menu} } })`, differs("note", "acme-menu"));
  itFails(
    "slotRecipe({ parts: { $block: acmeSelect.$block, root: acmeSelect.root } })",
    differs("trigger"),
  );

  for (const parts of [
    "extendParts(acmeSelect, { trigger: {} })",
    "{ ...acmeSelect, ...extendParts(acmeSelect, { trigger: {} }) }",
  ]) {
    itFails(
      `slotRecipe({ parts: ${parts} })`,
      'dx-styles slotRecipe() key "parts" holds an extension. Pass the block alone, the result of defineParts(). For a part that the extension adds, write recipe({ part }).',
    );
  }

  itFails(
    "slotRecipe({ parts: acmeSelect, base: { $block: { gap: 1 } } })",
    'dx-styles slotRecipe() base references unknown slot "$block".',
  );
  itFails(
    "slotRecipe({ part: acmeSelect.root })",
    'dx-styles slotRecipe() has an unknown key "part". Known keys: parts, slots, base, variants, compoundVariants, defaultVariants, variantAttributes. Remove or correct the key.',
  );
});

describe("wrong slots", () => {
  for (const [slots, value] of [
    ['"fade"', '"fade"'],
    ["null", "null"],
    ["acmeSelect", "an object"],
    ['["fade", 1, { a: 1 }]', '["fade", 1, an object]'],
  ]) {
    for (const start of ["", "parts: acmeSelect, "]) {
      itFails(
        `slotRecipe({ ${start}slots: ${slots}, base: {} })`,
        `dx-styles slotRecipe() key "slots" is ${value}. Write a list of names. A block, the result of defineParts(), goes into "parts".`,
      );
    }
  }

  for (const config of ["{}", "{ slots: undefined }"]) {
    itFails(
      `slotRecipe(${config})`,
      'dx-styles slotRecipe() key "slots" is undefined. Write a list of names. A block, the result of defineParts(), goes into "parts".',
    );
  }

  itFails(
    'slotRecipe({ parts: acmeSelect, slots: ["fade", "trigger"] })',
    'dx-styles slotRecipe() has the slot "trigger", which is a part of the block "acme-select". Rename the slot, or leave it out.',
  );
});

describe("a value that no variant has, in a recipe over parts", () => {
  const variants = "variants: { size: { sm: {}, 2: {} }, on: { true: {} } }";

  for (const [start, call] of [
    ["recipe({ part: acmeSelect.trigger", "recipe()"],
    ["slotRecipe({ parts: acmeSelect", "slotRecipe()"],
  ]) {
    for (const [rest, message] of [
      [
        'defaultVariants: { size: "md" }',
        'defaultVariants has size: "md", which variants does not have. Known values: 2, sm.',
      ],
      [
        "defaultVariants: { size: true }",
        "defaultVariants has size: true, which variants does not have. Known values: 2, sm.",
      ],
      [
        'defaultVariants: { sise: "sm" }',
        'defaultVariants has sise: "sm", which variants does not have. Known axes: size, on.',
      ],
      [
        'defaultVariants: { toString: "sm" }',
        'defaultVariants has toString: "sm", which variants does not have. Known axes: size, on.',
      ],
      [
        "defaultVariants: { size: 2 }",
        "defaultVariants has size: 2, which variants does not have. Known values: 2, sm.",
      ],
      [
        "defaultVariants: { size: undefined }",
        "defaultVariants has size: undefined, which variants does not have. Known values: 2, sm.",
      ],
      [
        "defaultVariants: { size: null }",
        "defaultVariants has size: null, which variants does not have. Known values: 2, sm.",
      ],
      [
        'compoundVariants: [{ size: "sm", css: {} }, { size: "md", css: {} }]',
        'compound variant #1 has size: "md", which variants does not have. Known values: 2, sm.',
      ],
      [
        'compoundVariants: [{ sise: "sm", css: {} }]',
        'compound variant #0 references unknown variant axis "sise".',
      ],
    ]) {
      itFails(`${start}, ${variants}, ${rest} })`, `dx-styles ${call} ${message}`);
    }

    it(`${call} takes false where an axis has only true, and the text of a number that is a key`, async () => {
      const { definition } = await build(
        `${start}, ${variants}, defaultVariants: { on: false, size: "2" }, compoundVariants: [{ on: false, css: {} }] })`,
      );

      expect(definition).toMatchObject({
        compoundVariants: [{ matches: { on: "false" } }],
        defaultVariants: { on: "false", size: "2" },
      });
    });
  }

  itFails(
    'recipe({ part: acmeSelect.trigger, defaultVariants: { size: "sm" } })',
    'dx-styles recipe() defaultVariants has size: "sm", which variants does not have. Known axes: none.',
  );

  it("does not take the styles of a compound variant for a value of an axis css", async () => {
    const { definition } = await build(
      "recipe({ part: acmeSelect.trigger, variants: { css: { x: {} } }, compoundVariants: [{ css: { gap: 1 } }] })",
    );

    expect(definition).toMatchObject({ compoundVariants: [{ matches: {} }] });
  });

  it("passes in a recipe without parts, as in 1.x", async () => {
    const { definition } = await build(`recipe({ ${variants}, defaultVariants: { size: "md" } })`);

    expect(definition).toMatchObject({ defaultVariants: { size: "md" } });
  });
});

describe("the classes of parts without the plugin", () => {
  // A style of these tests alone: `css()` keeps a class that any test has made a handle of.
  const own = { color: "#471147" };

  for (const [entryName, entry] of runtimeEntries) {
    // Each entry has blocks of its own, since a class is known to the whole process.
    const id = entryName.replaceAll("/", "-");
    const kit = entry.defineParts(`${id}-kit`, { root: {}, trigger: {}, value: {} });
    const addBlue = (style: unknown): string => entry.css(style as never, { color: "blue" });
    const styles = entry.slotRecipe({
      base: { fade: { opacity: 0 }, trigger: own },
      parts: kit,
      slots: ["fade"],
      variants: { size: { sm: { trigger: { gap: 1 } } } },
    });

    it(`${entryName} puts them first`, () => {
      expect(styles({ size: "sm" })).toEqual({
        fade: entry.css({ opacity: 0 }),
        root: `${id}-kit`,
        trigger: `${id}-kit__trigger ${entry.css(own)} ${entry.css({ gap: 1 })}`,
        value: `${id}-kit__value`,
      });
      expect(entry.recipe({ part: kit.trigger })()).toBe(`${id}-kit__trigger`);
      expect(entry.recipe({ base: own, part: kit.trigger })()).toBe(
        `${id}-kit__trigger ${entry.css(own)}`,
      );
    });

    it(`${entryName} composes what a recipe returns`, () => {
      const { root, trigger } = styles();

      expect(addBlue(trigger)).toBe(`${id}-kit__trigger ${entry.css({ color: "blue" })}`);
      expect(addBlue(root)).toBe(`${id}-kit ${entry.css({ color: "blue" })}`);
    });

    it(`${entryName} gives a handle for each part`, () => {
      const { slots } = entry.createSlotRecipeStyleHandles(
        entry.slotRecipe({ base: { trigger: { color: "green" } }, parts: kit, slots: ["fade"] }),
      );

      expect(Object.keys(slots)).toEqual(["root", "trigger", "value"]);
      expect(addBlue(slots.value)).toBe(`${id}-kit__value ${entry.css({ color: "blue" })}`);
    });

    it(`${entryName} takes the class of a part as a style only after a recipe over it`, () => {
      const { $block, root } = entry.defineParts(`${id}-later`, { root: {} });
      const className = root.className as never;
      const message = "dx-styles css() supports only previously declared css() results";

      expect(() => addBlue(className)).toThrow(message);
      expect(() => entry.recipe({ base: className, part: root })).toThrow(message);
      expect(() => entry.recipe({ part: root, variants: { on: { true: className } } })).toThrow(
        message,
      );
      expect(() =>
        entry.slotRecipe({ base: { root: className }, parts: { $block, root } }),
      ).toThrow(message);
      entry.recipe({ part: root });
      expect(addBlue(className)).toBe(`${id}-later ${entry.css({ color: "blue" })}`);
    });
  }

  it("resolveStyle() reads the style of a part", () => {
    const [, [, { css, defineParts, resolveStyle, slotRecipe }]] = runtimeEntries;
    const styles = slotRecipe({
      base: { trigger: own },
      parts: defineParts("acme-resolved", { root: {}, trigger: {} }),
    });

    expect(resolveStyle(styles().trigger)).toEqual(own);
    expect(resolveStyle(styles().root)).toEqual({});
    expect(resolveStyle(css(styles().trigger as never, { gap: 1 }))).toEqual({
      ...own,
      gap: 1,
    });
  });
});
