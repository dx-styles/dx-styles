import { describe, expect, it } from "bun:test";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

import { buildExpression, itFails, runExpression, runtimeEntries } from "./in-every-entry";
import { createStylisPreprocessorOn } from "./stylis-4.3-preprocessor";
import { projectRoot, type StyleTransformOptions, transformStyles } from "./wyw-transform";

/**
 * The parts and the states of `defineParts()`: the value that the build writes
 * and the functions without the plugin return, the CSS of its handles, and the
 * message of each wrong call, one in every entry.
 *
 * Needs the compiled processors and `dist/`: run `bun run build:wyw` and
 * `bun run build:js` first.
 */

const states = `{
  disabled: { attribute: "disabled" },
  open: { attribute: "data-state", value: "open" },
  side: ["top", "bottom"],
}`;
const select = `defineParts("acme-select", {
  root: { states: ["disabled"] },
  popup: { states: ["open", "side"] },
  itemIndicator: {},
}, { states: ${states} })`;

/** A block with one part, `root`, that has each of the states. */
const withStates = (vocabulary: string, names: string) =>
  `defineParts("acme-select", { root: { states: ${names} } }, { states: ${vocabulary} })`;
const withState = (entry: string) => withStates(`{ on: ${entry} }`, '["on"]');
const withClass = (className: string) =>
  `defineParts("acme-select", { root: { className: ${className} } })`;

/**
 * The selectors that a state may have, with the strings that each gives, and some
 * that it may not have. Everything that reads or writes a state holds to this file.
 */
const selectorStates = JSON.parse(
  readFileSync(join(projectRoot, "test/selector-states.json"), "utf8"),
) as {
  readonly accepted: readonly Readonly<Record<"is" | "not" | "selector" | "when", string>>[];
  readonly refused: readonly string[];
};

/** The value of the `export const value` that the build wrote. */
function readLiteral(code: string): unknown {
  const literal = /(?:^|\n)export const value = (?<text>[^]*?);?\s*$/u.exec(code)?.groups?.text;
  expect(literal, code).toBeDefined();
  // eslint-disable-next-line @typescript-eslint/no-implied-eval -- the build wrote this literal
  return (new Function(`return ${literal};`) as () => unknown)();
}

/** The value of an expression, which is the same in a build and in every entry. */
async function valueOf(expression: string): Promise<unknown> {
  const { code, cssText } = await buildExpression(expression);
  const value = readLiteral(code);

  expect(cssText).toBe("");
  // A build under `eval.strategy: "static"` reads neither.
  expect(code).not.toMatch(/undefined|Object\./u);

  for (const [entryName, entry] of runtimeEntries) {
    expect(runExpression(expression, entry), entryName).toStrictEqual(value);
  }

  return value;
}

type Handles = Readonly<
  Record<
    string,
    Readonly<Record<"className" | "selector", string>> &
      Readonly<Record<"is" | "not" | "when", Readonly<Record<string, unknown>>>>
  >
>;

const handlesOf = async (expression: string) => (await valueOf(expression)) as Handles;

/** The handle strings of a state of the part `root`. */
async function stateOf(expression: string, name = "on"): Promise<unknown> {
  const { root } = await handlesOf(expression);
  return [root.is[name], root.not[name], root.when[name]];
}

const matching = (condition: string) => [
  `&${condition}`,
  `&:not(${condition})`,
  `.acme-select${condition}`,
];

let packageIndex = 0;

/**
 * Builds the modules of an application in a folder of its own. `files` holds the
 * packages that it imports, by their paths in `node_modules`.
 */
function buildModule(
  source: string,
  strategy: "hybrid" | "static",
  files: Readonly<Record<string, string>> = {},
  options: StyleTransformOptions = {},
) {
  packageIndex += 1;
  const root = join(projectRoot, ".tmp", "parts", `case-${packageIndex}`);
  // An evaluation in Node starts in this folder.
  mkdirSync(root, { recursive: true });

  for (const [path, text] of Object.entries(files)) {
    const file = join(root, "node_modules", path);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, text);
  }

  return transformStyles(source, join(root, "module.ts"), {
    ...options,
    pluginOptions: { eval: { strategy } },
    root,
  });
}

describe("a block", () => {
  it("is a literal of its declaration and a handle for each part", async () => {
    const value = await valueOf(select);

    expect(value).toStrictEqual({
      $block: {
        name: "acme-select",
        parts: {
          itemIndicator: {},
          popup: { states: ["open", "side"] },
          root: { states: ["disabled"] },
        },
        states: {
          disabled: { attribute: "disabled" },
          open: { attribute: "data-state", value: "open" },
          side: ["top", "bottom"],
        },
        version: 1,
      },
      itemIndicator: {
        block: "acme-select",
        className: "acme-select__item-indicator",
        is: {},
        key: "itemIndicator",
        kind: "dx-styles/part",
        not: {},
        selector: ".acme-select__item-indicator",
        version: 1,
        when: {},
      },
      popup: {
        block: "acme-select",
        className: "acme-select__popup",
        is: {
          open: '&[data-state="open"]',
          side: {
            any: '&:is([data-side="top"], [data-side="bottom"])',
            bottom: '&[data-side="bottom"]',
            top: '&[data-side="top"]',
          },
        },
        key: "popup",
        kind: "dx-styles/part",
        not: {
          open: '&:not([data-state="open"])',
          side: {
            any: '&:not(:is([data-side="top"], [data-side="bottom"]))',
            bottom: '&:not([data-side="bottom"])',
            top: '&:not([data-side="top"])',
          },
        },
        selector: ".acme-select__popup",
        version: 1,
        when: {
          open: '.acme-select__popup[data-state="open"]',
          side: {
            any: '.acme-select__popup:is([data-side="top"], [data-side="bottom"])',
            bottom: '.acme-select__popup[data-side="bottom"]',
            top: '.acme-select__popup[data-side="top"]',
          },
        },
      },
      root: {
        block: "acme-select",
        className: "acme-select",
        is: { disabled: "&[disabled]" },
        key: "root",
        kind: "dx-styles/part",
        not: { disabled: "&:not([disabled])" },
        selector: ".acme-select",
        version: 1,
        when: { disabled: ".acme-select[disabled]" },
      },
    });
  });

  it("needs no options", async () => {
    const value = await valueOf('defineParts("acme-select", { root: {}, itemIndicator: {} })');

    expect(value).toMatchObject({
      $block: { states: {} },
      itemIndicator: { className: "acme-select__item-indicator", is: {}, not: {}, when: {} },
      root: { className: "acme-select", is: {}, not: {}, when: {} },
    });
  });

  it("keeps the class that a part declares, and publishes that it does", async () => {
    const value = await valueOf(
      'defineParts("acme-select", { item: { className: "Item", states: ["on"] } }, { states: { on: true } })',
    );

    expect(value).toMatchObject({
      $block: { parts: { item: { className: "Item", states: ["on"] } } },
      item: { className: "Item", selector: ".Item", when: { on: ".Item[data-on]" } },
    });
  });

  it("holds no field that is undefined", async () => {
    const value = await valueOf(
      'defineParts("acme-select", { root: { className: undefined, states: ["on"] }, label: { states: undefined } }, { states: { on: { attribute: undefined, value: "yes" } } })',
    );

    expect(value).toMatchObject({ root: { className: "acme-select", is: { on: '&[data-on="yes"]' } } });
    expect((value as { $block: unknown }).$block).toStrictEqual({
      name: "acme-select",
      parts: { label: {}, root: { states: ["on"] } },
      states: { on: { value: "yes" } },
      version: 1,
    });
    expect(
      await valueOf('defineParts("acme-select", { root: {} }, { states: undefined })'),
    ).toStrictEqual(await valueOf('defineParts("acme-select", { root: {} })'));
  });

  it("publishes a state that none of its parts lists", async () => {
    expect(await valueOf(`defineParts("acme-select", { root: {} }, { states: ${states} })`)).toMatchObject({
      $block: { states: { side: ["top", "bottom"] } },
      root: { is: {} },
    });
  });

  it("takes names of Object.prototype for parts, states and values", async () => {
    const value = await handlesOf(
      'defineParts("acme-select", { constructor: { states: ["toString", "valueOf"] } }, { states: { toString: true, valueOf: ["constructor", "toString"] } })',
    );

    expect(Object.keys(value)).toEqual(["$block", "constructor"]);
    expect(value.constructor).toMatchObject({
      className: "acme-select__constructor",
      is: {
        toString: "&[data-to-string]",
        valueOf: {
          constructor: '&[data-value-of="constructor"]',
          toString: '&[data-value-of="toString"]',
        },
      },
    });
  });

  it("has no state that is only a name of Object.prototype", async () => {
    const value = await handlesOf('defineParts("acme-select", { root: {} })');

    expect(Object.keys(value.root.is)).toEqual([]);
    expect(Object.keys(value)).toEqual(["$block", "root"]);
  });

  it("may have two parts whose classes differ in the case of a letter outside ASCII", async () => {
    expect(
      Object.keys(
        await handlesOf('defineParts("acme-select", { a: { className: "É" }, b: { className: "é" } })'),
      ),
    ).toEqual(["$block", "a", "b"]);
  });
});

describe("a state", () => {
  it("is the presence of an attribute", async () => {
    expect(await stateOf(withState("true"))).toEqual(matching("[data-on]"));
    expect(await stateOf(withState('{ attribute: "data-hover" }'))).toEqual(matching("[data-hover]"));
    expect(await stateOf(withState('{ attribute: "disabled" }'))).toEqual(matching("[disabled]"));
    // An attribute that a custom element reflects.
    expect(await stateOf(withState('{ attribute: "has-value" }'))).toEqual(matching("[has-value]"));
  });

  it("is one value of an attribute", async () => {
    expect(await stateOf(withState('{ value: "true" }'))).toEqual(matching('[data-on="true"]'));
    expect(await stateOf(withState('{ attribute: "aria-expanded", value: "true" }'))).toEqual(
      matching('[aria-expanded="true"]'),
    );
  });

  it("takes the name of its attribute from its own in kebab case", async () => {
    expect(await stateOf(withStates("{ isOpenNow: true }", '["isOpenNow"]'), "isOpenNow")).toEqual(
      matching("[data-is-open-now]"),
    );
    expect(
      await stateOf(withStates('{ "focus-ring": true }', '["focus-ring"]'), "focus-ring"),
    ).toEqual(matching("[data-focus-ring]"));
  });

  it("is one of a list of values, in the order of the list", async () => {
    const any = ':is([data-on="2"], [data-on="1"])';

    for (const entry of ['["2", "1"]', '{ values: ["2", "1"] }']) {
      expect(await stateOf(withState(entry))).toEqual(
        [0, 1, 2].map((index) => ({
          "1": matching('[data-on="1"]')[index],
          "2": matching('[data-on="2"]')[index],
          any: matching(any)[index],
        })),
      );
    }

    const { root } = await handlesOf(
      withState('{ attribute: "aria-sort", values: ["ascending", "none"] }'),
    );
    expect(root.is.on).toEqual({
      any: '&:is([aria-sort="ascending"], [aria-sort="none"])',
      ascending: '&[aria-sort="ascending"]',
      none: '&[aria-sort="none"]',
    });
  });

  it("may read an attribute that another state of the part reads for other values", async () => {
    const vocabulary = `{
      closed: { attribute: "data-state", value: "closed" },
      moving: { attribute: "data-state", values: ["opening", "closing"] },
      open: { attribute: "data-state", value: "open" },
    }`;

    expect(
      (await handlesOf(withStates(vocabulary, '["open", "closed", "moving"]'))).root.is,
    ).toEqual({
      closed: '&[data-state="closed"]',
      moving: {
        any: '&:is([data-state="opening"], [data-state="closing"])',
        closing: '&[data-state="closing"]',
        opening: '&[data-state="opening"]',
      },
      open: '&[data-state="open"]',
    });
  });

  it("may stand twice in the list of a part", async () => {
    expect(await stateOf(withStates("{ on: true }", '["on", "on"]'))).toEqual(matching("[data-on]"));
  });

  it("may read an attribute that a state of another part reads", async () => {
    const value = await handlesOf(
      `defineParts("acme-table", { cell: { states: ["align"] }, header: { states: ["place"] } }, {
        states: { align: { attribute: "data-align", values: ["start"] }, place: { attribute: "data-align", values: ["start", "end"] } },
      })`,
    );

    expect(value.cell.is.align).toMatchObject({ start: '&[data-align="start"]' });
    expect(value.header.is.place).toMatchObject({ start: '&[data-align="start"]' });
  });
});

describe("a state on a selector", () => {
  for (const { is, not, selector, when } of selectorStates.accepted) {
    it(`gives ${selector} as written`, async () => {
      const expression = withState(`{ selector: ${JSON.stringify(selector)} }`);

      expect(await stateOf(expression)).toEqual([is, not, when]);
      expect(await valueOf(expression)).toMatchObject({ $block: { states: { on: { selector } } } });
    });
  }

  for (const copy of ["stylis", "stylis-4.3.0"] as const) {
    it(`comes out of ${copy === "stylis" ? "WyW's stylis" : copy} unchanged`, async () => {
      const file = join(projectRoot, ".tmp", "parts", "selectors.ts");
      const { cssText } = await transformStyles(
        [
          'import { css } from "dx-styles";',
          "export const card = css({",
          ...selectorStates.accepted.flatMap(({ is, not, when }) =>
            [is, not, `${when} &`].map((key) => `  ${JSON.stringify(key)}: { color: "red" },`),
          ),
          "});",
        ].join("\n"),
        file,
        {
          classNameSlug: "[title]",
          ...(copy === "stylis"
            ? {}
            : { preprocessor: await createStylisPreprocessorOn(copy, file) }),
        },
      );

      expect(cssText.trim()).toBe(
        selectorStates.accepted
          .flatMap(({ is, not, when }) => [
            is.replace("&", ".card"),
            not.replace("&", ".card"),
            `${when} .card`,
          ])
          .map((selector) => `${selector}{color:red;}`)
          .join(""),
      );
    });
  }

  it("may stand beside another one, and beside a state on an attribute that its selector reads", async () => {
    const { root } = await handlesOf(
      withStates(
        '{ on: true, off: { selector: ":not([data-on])" }, busy: { selector: ".is-busy" } }',
        '["on", "off", "busy"]',
      ),
    );

    expect(root.is).toEqual({ busy: "&.is-busy", off: "&:not([data-on])", on: "&[data-on]" });
  });
});

describe("a local state of a part", () => {
  const combo = `defineParts("acme-combo", {
    root: { localStates: { disabled: { selector: ".acme-combo-off" }, wide: true } },
    option: {
      localStates: { disabled: { selector: ".acme-combo-option-off" }, size: ["small", "large"] },
      states: ["open"],
    },
  }, { states: ${states} })`;

  it("stands beside the states that the part lists", async () => {
    const value = await handlesOf(combo);

    expect(value.option).toMatchObject({
      is: {
        disabled: "&.acme-combo-option-off",
        open: '&[data-state="open"]',
        size: {
          any: '&:is([data-size="small"], [data-size="large"])',
          large: '&[data-size="large"]',
          small: '&[data-size="small"]',
        },
      },
      not: { disabled: "&:not(.acme-combo-option-off)" },
      when: { disabled: ".acme-combo__option.acme-combo-option-off" },
    });
    expect(value.root.is).toEqual({ disabled: "&.acme-combo-off", wide: "&[data-wide]" });
  });

  it("is published with its part, without the fields that are undefined", async () => {
    expect(
      await valueOf(
        'defineParts("acme-tag", { root: { localStates: { on: { attribute: undefined, value: "yes" } } }, label: { localStates: undefined } })',
      ),
    ).toMatchObject({
      $block: { parts: { label: {}, root: { localStates: { on: { value: "yes" } } } }, states: {} },
      root: { is: { on: '&[data-on="yes"]' } },
    });
    expect(await valueOf(combo)).toMatchObject({
      $block: {
        parts: {
          option: {
            localStates: {
              disabled: { selector: ".acme-combo-option-off" },
              size: ["small", "large"],
            },
            states: ["open"],
          },
        },
      },
    });
  });
});

describe("a block under each strategy of evaluation", () => {
  const vocabulary = `export const states = ${states};\n`;
  const plain = {
    "northwind/index.js": vocabulary,
    "northwind/package.json": '{ "name": "northwind", "type": "module", "exports": "./index.js" }',
  };
  const body = (vocabularyText: string) =>
    `export const value = ${select.replace(states, vocabularyText)};`;

  for (const strategy of ["static", "hybrid"] as const) {
    it(`is a literal when its vocabulary is imported or spread, with ${strategy}`, async () => {
      const expected = await valueOf(select);
      const imports = 'import { defineParts } from "dx-styles";\nimport { states } from "northwind";\n';

      for (const text of ["states", "{ ...states }"]) {
        const { code } = await buildModule(`${imports}${body(text)}`, strategy, plain);
        expect(readLiteral(code)).toStrictEqual(expected);
      }
    });

    it(`gives its handles to the styles of an application, with ${strategy}`, async () => {
      const { code } = await buildExpression(select);
      const { cssText } = await buildModule(
        [
          'import { css } from "dx-styles";',
          'import { value as select } from "acme";',
          "const { popup, root } = select;",
          "export const card = css({",
          '  [select.popup.is.side.top]: { color: "red" },',
          '  [popup.not.side.any]: { color: "green" },',
          '  [`${root.when.disabled} &`]: { color: "blue" },',
          '  [`${root.selector}:where(${popup.selector}) &`]: { color: "navy" },',
          "});",
        ].join("\n"),
        strategy,
        {
          "acme/index.js": code,
          "acme/package.json": '{ "name": "acme", "type": "module", "exports": "./index.js" }',
        },
        { classNameSlug: "[title]" },
      );

      expect(cssText).toBe(
        [
          '.card[data-side="top"]{color:red;}',
          '.card:not(:is([data-side="top"], [data-side="bottom"])){color:green;}',
          ".acme-select[disabled] .card{color:blue;}",
          ".acme-select:where(.acme-select__popup) .card{color:navy;}\n",
        ].join(""),
      );
    });
  }
});

describe("a property under two conditions of one state", () => {
  it("builds in the atomic output, where the conditions never meet", async () => {
    const { cssText } = await buildModule(
      [
        'import { css, defineParts } from "dx-styles";',
        `const select = ${select};`,
        "export const card = css({",
        '  [select.popup.is.side.any]: { color: "red" },',
        '  [select.popup.is.side.top]: { zIndex: "1" },',
        '  [select.popup.not.side.any]: { color: "green", zIndex: "2" },',
        "});",
      ].join("\n"),
      "static",
      {},
      { dxStyles: { output: "atomic" } },
    );

    for (const declaration of ["color:red", "color:green", "z-index:1", "z-index:2"]) {
      expect(cssText).toContain(`{${declaration};}`);
    }
  });
});

describe("a value that CSS reads as text", () => {
  const values = ["a b", "a,b", "a;b", "a}", "a */ b", "(a", "]", "it's", "//a", "a@2x", "é", "A"];

  it("reaches the CSS as written", async () => {
    const block = `defineParts("acme-select", { root: { states: ["on"] } }, { states: { on: ${JSON.stringify(values)} } })`;
    const { cssText } = await buildModule(
      [
        'import { css, defineParts } from "dx-styles";',
        `const select = ${block};`,
        "export const card = css({",
        ...values.flatMap((value, index) =>
          (["is", "not"] as const).map(
            (form) => `[select.root.${form}.on[${JSON.stringify(value)}]]: { zIndex: "${index}" },`,
          ),
        ),
        "});",
      ].join("\n"),
      "static",
      {},
      { classNameSlug: "[title]" },
    );

    expect(cssText.trim()).toBe(
      values
        .flatMap((value, index) => [
          `.card[data-on="${value}"]{z-index:${index};}`,
          `.card:not([data-on="${value}"]){z-index:${index};}`,
        ])
        .join(""),
    );
  });
});

describe("a wrong argument", () => {
  const block = 'Write lowercase letters, digits and "-", with a letter first.';

  itFails("defineParts()", `dx-styles defineParts() got the block name undefined. ${block}`);
  itFails(
    'defineParts("AcmeSelect", { root: {} })',
    `dx-styles defineParts() got the block name "AcmeSelect". ${block}`,
  );
  itFails(
    'defineParts("acme-select")',
    "dx-styles defineParts() argument 2 is undefined. Write an object.",
  );
  itFails(
    'defineParts("acme-select", { root: {} }, "acme")',
    'dx-styles defineParts() argument 3 is "acme". Write an object.',
  );
  itFails(
    'defineParts("acme-select", { root: {} }, { state: {} })',
    'dx-styles defineParts() has an unknown option "state". Known options: states. Remove or correct the key.',
  );
  itFails(
    'defineParts("acme-select", { root: {} }, { states: ["on"] })',
    'dx-styles defineParts() option "states" is an array. Write an object.',
  );
});

describe("a wrong part", () => {
  const key = (name: string) =>
    `dx-styles defineParts() has the part key ${JSON.stringify(name)}. Write letters and digits, with a lowercase letter first and no two capitals before a lowercase letter, as in linkUrlText.`;

  for (const name of ["item-icon", "Item", "linkURLText", "2nd", "$block", "__proto__"]) {
    itFails(`defineParts("acme-select", { [${JSON.stringify(name)}]: {} })`, key(name));
  }

  itFails(
    'defineParts("acme-select", { root: undefined })',
    'dx-styles defineParts() part "root" is undefined. Write an object.',
  );
  itFails(
    'defineParts("acme-select", { root: "acme" })',
    'dx-styles defineParts() part "root" is "acme". Write an object.',
  );
  itFails(
    'defineParts("acme-select", { root: { clasName: "Root" } })',
    'dx-styles defineParts() part "root" has an unknown key "clasName". Known keys: className, states, localStates. Remove or correct the key.',
  );

  for (const className of ['"a b"', '"1a"', '"-1a"', '"--a"', '""', '"a:b"', "null", '["a"]']) {
    itFails(withClass(className), "which is not one class name without escapes. Use letters, digits,");
  }

  itFails(
    withClass('"a b"'),
    'dx-styles defineParts() part "root" has the class "a b", which is not one class name without escapes.',
  );
  itFails(
    withClass('"dx-k0_1b2c3d4e"'),
    'dx-styles defineParts() part "root" has the class "dx-k0_1b2c3d4e", which has the form of an atomic class, so cx() would drop it or another class. Write another name.',
  );
  itFails(
    'defineParts("acme-table", { rowId: {}, rowID: {} })',
    'dx-styles defineParts() parts "rowId" and "rowID" both have the class acme-table__row-id. Rename one, or give it a className.',
  );
  itFails(
    'defineParts("acme-table", { row: { className: "Row" }, item: { className: "row" } })',
    'dx-styles defineParts() parts "row" and "item" both have the class row. Rename one, or give it a className.',
  );
});

describe("a wrong list of states", () => {
  itFails(
    withStates("{ open: true }", '"open"'),
    'dx-styles defineParts() part "root" has the states "open". Write a list of names from the option states.',
  );
  itFails(
    withStates("{ open: true }", "null"),
    'dx-styles defineParts() part "root" has the states null. Write a list of names from the option states.',
  );
  itFails(
    withStates("{ open: true }", '["opne"]'),
    'dx-styles defineParts() part "root" lists the state "opne", which the option states does not have.',
  );
  itFails(
    'defineParts("acme-select", { root: { states: ["toString"] } })',
    'dx-styles defineParts() part "root" lists the state "toString", which the option states does not have.',
  );

  const local = (names: string, localStates: string) =>
    `defineParts("acme-select", { root: { states: ${names}, localStates: ${localStates} } }, { states: { on: true } })`;

  itFails(
    local('["on"]', '{ on: { selector: ".is-on" } }'),
    'dx-styles defineParts() part "root" lists the state "on" and has a local state of that name.',
  );
  itFails(
    local('["on"]', '{ off: { attribute: "data-on", value: "no" } }'),
    'dx-styles defineParts() part "root" has the states "on" and "off", which one value of data-on may both match. Give each values that the other does not have, or remove one of them.',
  );
  itFails(
    local("[]", '{ on: true, off: { attribute: "data-on", value: "no" } }'),
    'dx-styles defineParts() part "root" has the states "on" and "off", which one value of data-on may both match. Give each values that the other does not have, or remove one of them.',
  );
  itFails(
    local("[]", '["on"]'),
    'dx-styles defineParts() part "root" key "localStates" is an array. Write an object.',
  );
  itFails(
    local("[]", "{ On: true }"),
    'dx-styles defineParts() part "root" has the state name "On". Write it as a part key',
  );
  itFails(
    local("[]", "{ on: false }"),
    'dx-styles defineParts() part "root" state "on" is none of the forms of a state.',
  );

  for (const [open, closed] of [
    ["true", '{ attribute: "data-open", value: "no" }'],
    ["true", '{ attribute: "data-open" }'],
    ['["yes", "half"]', '{ attribute: "data-open", values: ["no", "half"] }'],
  ]) {
    itFails(
      withStates(
        `{ open: ${open}, busy: true, closed: ${closed} }`,
        '["open", "busy", "closed"]',
      ),
      'dx-styles defineParts() part "root" has the states "open" and "closed", which one value of data-open may both match. Give each values that the other does not have, or remove one of them.',
    );
  }
});

describe("a wrong state", () => {
  for (const name of ["Open", "is_open", "isURLOpen", "2nd", "", "__proto__"]) {
    itFails(
      `defineParts("acme-select", { root: {} }, { states: { [${JSON.stringify(name)}]: true } })`,
      `dx-styles defineParts() has the state name ${JSON.stringify(name)}. Write it as a part key, such as linkUrlText, or with lowercase letters, digits and "-", a letter first.`,
    );
  }

  itFails(
    withState('{ vale: "a" }'),
    'dx-styles defineParts() state "on" has an unknown key "vale". Known keys: attribute, value, values, selector. Remove or correct the key.',
  );

  const forms =
    'dx-styles defineParts() state "on" is none of the forms of a state. Write true, a list of values, { attribute }, { value }, { values } or { selector }. An attribute may stand beside value or values. A list has a value, and an attribute is lowercase letters, digits and "-", with a letter first.';

  for (const entry of [
    "[]",
    "{}",
    "false",
    "undefined",
    "null",
    '"on"',
    "{ value: undefined }",
    "{ selector: undefined }",
    '{ value: "a", values: ["b"] }',
    "{ values: [] }",
    '{ values: "a" }',
    '{ attribute: "data-On" }',
    '{ attribute: "xlink:href", value: "a" }',
    '{ attribute: "", value: "a" }',
    "{ attribute: null }",
  ]) {
    itFails(withState(entry), forms);
  }

  for (const attribute of ["aria-expanded", "aria-busy"]) {
    itFails(
      withState(`{ attribute: "${attribute}" }`),
      `dx-styles defineParts() state "on" is the presence of ${attribute}, which may be there with the value "false". Give it a value, or write { selector: "[${attribute}]" }.`,
    );
  }
});

describe("a wrong selector of a state", () => {
  const advice = (selector: string) =>
    `dx-styles defineParts() state "on" has the selector ${selector}. Write one compound of classes, attribute selectors and pseudo-classes on one line, such as ".is-open:not(:hover)", and no other key in the entry. A comma, a space, a tag or an id goes into brackets, as in ":is(:disabled, fieldset:disabled *)". Nowhere stands an "&", a pseudo-element, a comment, a ":has()" in another one, or a class that needs a "\\". An attribute selector has its value in quotes, no spaces and no flag but "i", as in '[data-mode="edit"]'; a string holds no "\\", "&", "{", "/*", "</", control character, line separator, or ":" or "@" before a letter, "-" or ":". The pseudo-classes are, in lower case, :active, :autofill, :checked, :default, :defined, :disabled, :empty, :enabled, :first-child, :first-of-type, :focus, :focus-visible, :focus-within, :hover, :in-range, :indeterminate, :invalid, :last-child, :last-of-type, :link, :modal, :only-child, :only-of-type, :open, :optional, :out-of-range, :popover-open, :required, :root, :target, :user-invalid, :user-valid, :valid, :visited, and with brackets :is(), :where(), :not(), :has(), :nth-child(), :nth-last-child(), :nth-of-type(), :nth-last-of-type() and :state().`;

  for (const selector of selectorStates.refused) {
    itFails(withState(`{ selector: ${JSON.stringify(selector)} }`), advice(JSON.stringify(selector)));
  }

  // In time that grows with the text, not with a power of its names.
  itFails(withState('{ selector: `:is(${"-a ".repeat(40)}!)` }'), "Write one compound of classes");

  for (const selector of [".${undefined}", ":is(.${{}}, .a)", '[data-x="${{}}"]']) {
    itFails(
      withState(`{ selector: \`${selector}\` }`),
      'which holds an object or undefined. Write each class as text, not as the result of css() or a class of a CSS module, and after a state with a list of values write one of them or "any".',
    );
  }

  itFails(withState('{ selector: ":hover", attribute: "data-on" }'), advice('":hover"'));
  itFails(withState('{ selector: ":hover", values: ["a"] }'), advice('":hover"'));
  itFails(withState("{ selector: null }"), advice("null"));
  itFails(withState('{ selector: [":hover"] }'), advice("an array"));
  itFails(
    'defineParts("acme-select", { root: { localStates: { on: { selector: ":hover, :focus" } } } })',
    'dx-styles defineParts() part "root" state "on" has the selector ":hover, :focus". Write one',
  );
});

describe("a state with a list of values in place of one of its selectors", () => {
  itFails(
    `css({ [\`\${${withState('["a"]')}.root.when.on} &\`]: { color: "red" } })`,
    'dx-styles style key "[object Object] &" contains "[object Object]"; class values cannot be interpolated into selector keys. Use slotRecipe() or a literal class/data-attribute selector instead — see docs/migration. For a state of a part that has a list of values, add one of them or "any", as in popup.when.side.top.',
  );
});

describe("a wrong value of a state", () => {
  const rule = (value: string) =>
    `dx-styles defineParts() state "on" has the value ${value}. Write a string that is not empty, "any" or "__proto__", that starts with no "$" and has no space at either end, and that holds no double quote, "\\", "&", "{", "/*", "</", control character, line separator, or ":" or "@" before a letter, "-" or ":".`;

  for (const value of [
    "",
    " a",
    "a ",
    "$a",
    "any",
    "__proto__",
    'a"b',
    "a\\b",
    "a&b",
    ":global(a)",
    "a{",
    "::placeholder",
    ":read-only",
    "@charset",
    "a @import",
    "a/*",
    "</style>",
    "a\nb",
    "a\u0000b",
    "a\u0085b",
    "a\u2028b",
    "a\u2029b",
  ]) {
    const text = JSON.stringify(value);
    itFails(withState(`["b", ${text}]`), rule(text));
  }

  itFails(withState('{ value: "any" }'), rule('"any"'));
  itFails(withState('{ attribute: "aria-sort", values: ["any"] }'), rule('"any"'));
  itFails(withState("{ value: 1 }"), rule("1"));
  itFails(withState("[undefined]"), rule("undefined"));
});
