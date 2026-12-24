import { describe, expect, it } from "bun:test";

import { buildExpression, itFails, runExpression, runtimeEntries } from "./in-every-entry";
import type { StyleTransformOptions } from "./wyw-transform";

/**
 * The option `variantAttributes` of recipes over parts: what the definition of a recipe holds, which
 * packages publish, and what is wrong in a declaration, in every entry. The block is `acmeSelect` of
 * `in-every-entry.ts`: the part `trigger` has the states `open`, on `data-state`, and `size`.
 *
 * Needs the compiled processors and `dist/`: run `bun run build:wyw` and
 * `bun run build:js` first.
 */

const outputs: readonly NonNullable<StyleTransformOptions["dxStyles"]>[] = [
  { output: "semantic" },
  { minifyClassNames: true, output: "semantic" },
  { output: "atomic" },
  { minifyClassNames: true, output: "atomic" },
];

type Definition = Readonly<Record<string, unknown>>;

/** The definition of the recipe that a build wrote. */
function readBuiltDefinition(code: string): Definition {
  const text = /createRuntime(?:Slot)?Recipe\((?<text>\{[^]*\})\);?\s*$/u.exec(code)?.groups?.text;
  expect(text, code).toBeDefined();
  // eslint-disable-next-line @typescript-eslint/no-implied-eval -- the build wrote this literal
  return (new Function(`return ${text};`) as () => Definition)();
}

/** The definition that a recipe of the library carries. */
function readOwnDefinition(recipe: unknown): Definition {
  const key = Object.getOwnPropertySymbols(recipe).find(({ description }) =>
    /^dx-styles\.\w*ecipeDefinition$/u.test(description ?? ""),
  );
  expect(key).toBeDefined();
  return Reflect.get(recipe as object, key as symbol) as Definition;
}

/** Builds the module of a recipe with class names that do not depend on its file. */
const build = (expression: string, dxStyles: StyleTransformOptions["dxStyles"] = {}) =>
  buildExpression(expression, { classNameSlug: "[title]", dxStyles });

/** The field of the definition, which is one in the build of each output and in each entry. */
async function readAttributes(expression: string): Promise<unknown> {
  const { variantAttributes } = readBuiltDefinition((await build(expression)).code);

  for (const dxStyles of outputs) {
    const { code } = await build(expression, dxStyles);
    expect(readBuiltDefinition(code).variantAttributes).toStrictEqual(variantAttributes);
  }

  for (const [entryName, entry] of runtimeEntries) {
    expect(
      readOwnDefinition(runExpression(expression, entry)).variantAttributes,
      entryName,
    ).toStrictEqual(variantAttributes);
  }

  return variantAttributes;
}

/** A slot recipe that declares the attributes of its variants for the part `note`, and a recipe of that part. */
const bothCalls = (rest: string) => [
  `slotRecipe({ parts: acmeSelect, variantAttributes: ["note"], ${rest} })`,
  `recipe({ part: acmeSelect.note, variantAttributes: true, ${rest} })`,
];

describe("the definition of a recipe that declares variantAttributes", () => {
  for (const [name, variants, attributes] of [
    [
      "the values of an axis",
      "{ size: { sm: {}, md: {} }, textAlign: { start: {} } }",
      {
        size: { md: { "data-size": "md" }, sm: { "data-size": "sm" } },
        textAlign: { start: { "data-text-align": "start" } },
      },
    ],
    [
      "values that are numbers, have a space or capitals",
      '{ size: { 1: {}, "bottom Start": {} } }',
      { size: { 1: { "data-size": "1" }, "bottom Start": { "data-size": "bottom Start" } } },
    ],
    [
      "presence for true, and nothing for false",
      "{ fullWidth: { true: {}, false: {} }, on: { true: {} } }",
      { fullWidth: { true: { "data-full-width": "" } }, on: { true: { "data-on": "" } } },
    ],
    [
      // Where `true` is chosen, the selector of `false` must not match.
      "presence for true, where the recipe has only false",
      "{ animated: { false: {} } }",
      { animated: { true: { "data-animated": "" } } },
    ],
    [
      "true and false as values, beside a third one",
      "{ checked: { true: {}, false: {}, mixed: {} } }",
      {
        checked: {
          false: { "data-checked": "false" },
          mixed: { "data-checked": "mixed" },
          true: { "data-checked": "true" },
        },
      },
    ],
    [
      "names that objects have of their own",
      '{ constructor: { toString: {} }, "link-url": { valueOf: {} } }',
      {
        constructor: { toString: { "data-constructor": "toString" } },
        "link-url": { valueOf: { "data-link-url": "valueOf" } },
      },
    ],
    ["an axis without values", "{ size: {} }", {}],
    ["no axes", "undefined", {}],
  ] as const) {
    it(`holds ${name}`, async () => {
      for (const expression of bothCalls(`variants: ${variants}`)) {
        expect(await readAttributes(expression), expression).toStrictEqual(attributes);
      }
    });
  }

  it("takes each part of a block, one of them twice, and a part that an extension adds", async () => {
    const attributes = { tone: { quiet: { "data-tone": "quiet" } } };
    const variants = "variants: { tone: { quiet: {} } }";

    for (const expression of [
      `slotRecipe({ parts: acmeSelect, variantAttributes: ["root", "trigger", "note", "label", "note"], ${variants} })`,
      `recipe({ part: extendParts(acmeSelect, { badge: {} }).badge, variantAttributes: true, ${variants} })`,
    ]) {
      expect(await readAttributes(expression)).toStrictEqual(attributes);
    }
  });

  for (const dxStyles of outputs) {
    it(`changes nothing else, with ${JSON.stringify(dxStyles)}`, async () => {
      const rest = `base: { gap: 1 }, defaultVariants: { size: "sm" },
        variants: { size: { sm: { gap: 2 }, md: {} } }, compoundVariants: [{ size: "md", css: { gap: 3 } }]`;
      const slotRest = rest.replaceAll(/\{ (?=gap)[^}]*\}/gu, (style) => `{ note: ${style} }`);

      for (const [declared, plain] of [
        [
          `recipe({ part: acmeSelect.note, variantAttributes: true, ${rest} })`,
          `recipe({ part: acmeSelect.note, ${rest} })`,
        ],
        [
          `slotRecipe({ parts: acmeSelect, variantAttributes: ["note"], ${slotRest} })`,
          `slotRecipe({ parts: acmeSelect, ${slotRest} })`,
        ],
      ]) {
        const { code, cssText } = await build(declared, dxStyles);
        const { variantAttributes, ...others } = readBuiltDefinition(code);
        const without = await build(plain, dxStyles);

        expect(variantAttributes).toBeDefined();
        expect(others).toStrictEqual(readBuiltDefinition(without.code));
        expect(cssText).not.toBe("");
        expect(cssText).toBe(without.cssText);
      }
    });
  }

  it("is not there where the option is left out or undefined", async () => {
    const rest = "variants: { size: { sm: {} } }";

    for (const start of [
      "recipe({ part: acmeSelect.note, ",
      "slotRecipe({ parts: acmeSelect, ",
      "recipe({ ",
      'slotRecipe({ slots: ["a"], ',
    ]) {
      const { code } = await build(`${start}${rest} })`);
      const withUndefined = `${start}variantAttributes: undefined, ${rest} })`;

      expect(code).not.toContain("ariantAttributes");
      expect((await build(withUndefined)).code).toBe(code);

      for (const [entryName, entry] of runtimeEntries) {
        expect(
          Object.keys(readOwnDefinition(runExpression(withUndefined, entry))),
          entryName,
        ).not.toContain("variantAttributes");
      }
    }
  });
});

describe("a wrong variantAttributes", () => {
  for (const [value, text] of [
    ["[]", "[]"],
    ['"root"', '"root"'],
    ["true", "true"],
    ["false", "false"],
    ["null", "null"],
    ["{ root: true }", "an object"],
    ['["triger", "note"]', '["triger", "note"]'],
    ["[acmeSelect.note]", "[an object]"],
    ['["toString"]', '["toString"]'],
    ['["$block"]', '["$block"]'],
  ]) {
    itFails(
      `slotRecipe({ parts: acmeSelect, variantAttributes: ${value} })`,
      `dx-styles slotRecipe() key "variantAttributes" is ${text}. Write a list of parts of the block, such as ["root"]. Its parts: root, trigger, note, label.`,
    );
  }

  itFails(
    'slotRecipe({ parts: acmeSelect, slots: ["fade"], variantAttributes: ["fade"] })',
    'dx-styles slotRecipe() key "variantAttributes" is ["fade"]. Write a list of parts of the block, such as ["root"]. Its parts: root, trigger, note, label.',
  );

  for (const [value, text] of [
    ["false", "false"],
    ['"note"', '"note"'],
    ['["note"]', '["note"]'],
    ["null", "null"],
  ]) {
    itFails(
      `recipe({ part: acmeSelect.note, variantAttributes: ${value} })`,
      `dx-styles recipe() key "variantAttributes" is ${text}. Write true, for the part of the recipe.`,
    );
  }

  itFails(
    "recipe({ base: { gap: 0 }, variantAttributes: true })",
    'dx-styles recipe() key "variantAttributes" needs "part", a part, such as select.trigger.',
  );
  itFails(
    'slotRecipe({ slots: ["root"], variantAttributes: ["root"] })',
    'dx-styles slotRecipe() key "variantAttributes" needs "parts", the result of defineParts().',
  );
});

describe("an axis that gives no attribute", () => {
  const values =
    'Write a string that is not empty, "any" or "__proto__", that starts with no "$" and has no space at either end, and that holds no double quote';

  for (const [variants, message] of [
    [
      '{ "is open": { a: {} } }',
      'has the axis name "is open". Write it as a part key, such as linkUrlText, or with lowercase letters, digits and "-", a letter first.',
    ],
    ['{ "is open": { true: {} } }', 'has the axis name "is open".'],
    ["{ URLText: { a: {} } }", 'has the axis name "URLText".'],
    ["{ align: { any: {} } }", `axis "align" has the value "any". ${values}`],
    ['{ align: { "": {} } }', `axis "align" has the value "". ${values}`],
    ["{ align: { a: {}, '\"': {} } }", `axis "align" has the value "\\"". ${values}`],
    ['{ align: { "a:b": {} } }', `axis "align" has the value "a:b". ${values}`],
    [
      '{ textAlign: { a: {} }, "text-align": { b: {} } }',
      'axes "textAlign" and "text-align" both write data-text-align. Rename one.',
    ],
    [
      '{ "text-align": { true: {} }, textAlign: { b: {} } }',
      'axes "text-align" and "textAlign" both write data-text-align. Rename one.',
    ],
  ]) {
    for (const expression of bothCalls(`variants: ${variants}`)) {
      itFails(expression, `dx-styles ${expression.slice(0, expression.indexOf("("))}() ${message}`);
    }

    it(`${variants} passes without the declaration`, async () => {
      for (const start of ["slotRecipe({ parts: acmeSelect", "recipe({ part: acmeSelect.note"]) {
        expect(await readAttributes(`${start}, variants: ${variants} })`)).toBeUndefined();
      }
    });
  }
});

describe("an axis whose attribute a state of the part has", () => {
  const message = (call: string, axis: string, attribute: string, state: string, part: string) =>
    `dx-styles ${call} axis "${axis}" writes ${attribute}, which the state "${state}" of the part "${part}" has. Rename the axis or the state.`;

  for (const [axis, values, attribute, state] of [
    ["size", "small: {}", "data-size", "size"],
    ["size", "other: {}", "data-size", "size"],
    ["size", "true: {}", "data-size", "size"],
    ["state", "a: {}", "data-state", "open"],
  ]) {
    itFails(
      `slotRecipe({ parts: acmeSelect, variants: { ${axis}: { ${values} } }, variantAttributes: ["note", "trigger"] })`,
      message("slotRecipe()", axis, attribute, state, "trigger"),
    );
    itFails(
      `recipe({ part: acmeSelect.trigger, variants: { ${axis}: { ${values} } }, variantAttributes: true })`,
      message("recipe()", axis, attribute, state, "trigger"),
    );
  }

  const partWith = (state: string) =>
    `defineParts("acme-menu", { item: { localStates: { mine: ${state} } } }).item`;

  for (const state of [
    "{ selector: '[data-tone]' }",
    "{ selector: '[data-tone=\"a\"]:hover' }",
    "{ selector: '.x:not(:is(:hover))[data-tone~=\"a\"]:not(:focus)' }",
    "{ selector: '[data-Tone=\"a\"]' }",
    '{ attribute: "data-tone", values: ["a", "b"] }',
  ]) {
    itFails(
      `recipe({ part: ${partWith(state)}, variants: { tone: { x: {} } }, variantAttributes: true })`,
      message("recipe()", "tone", "data-tone", "mine", "item"),
    );
  }

  for (const [name, expression] of [
    [
      "the part is not in the list",
      'slotRecipe({ parts: acmeSelect, variants: { size: { sm: {} } }, variantAttributes: ["root", "note"] })',
    ],
    [
      "the state has an attribute that starts with the name",
      "recipe({ part: acmeSelect.trigger, variants: { stat: { a: {} }, siz: { a: {} } }, variantAttributes: true })",
    ],
    [
      "the attribute may be of another element",
      `recipe({ part: ${partWith("{ selector: ':has(:is(.a, .b)[data-tone])' }")}, variants: { tone: { a: {} } }, variantAttributes: true })`,
    ],
    [
      "a class has the name of the attribute",
      `recipe({ part: ${partWith("{ selector: '.data-tone[data-tone-of]' }")}, variants: { tone: { a: {} } }, variantAttributes: true })`,
    ],
  ]) {
    it(`passes where ${name}`, async () => {
      expect(await readAttributes(expression)).toBeDefined();
    });
  }
});
