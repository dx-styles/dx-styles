import { describe, expect, it } from "bun:test";

import {
  buildModule,
  itFails,
  readLiteral,
  runExpression,
  runtimeEntries,
  valueOf,
} from "./in-every-entry";

/**
 * The value of `extendParts()`, which adds parts and states to the block of another
 * module, and the message of each wrong call. The block is `acmeSelect` of
 * `in-every-entry.ts`, whole or with a change that another version could write.
 *
 * Needs the compiled processors and `dist/`: run `bun run build:wyw` and
 * `bun run build:js` first.
 */

/** `acmeSelect` with other fields in its declaration, in the one of a part, or in a handle. */
const withBlock = (fields: string) =>
  `{ ...acmeSelect, $block: { ...acmeSelect.$block, ${fields} } }`;
const withStates = (states: string) =>
  withBlock(`states: { ...acmeSelect.$block.states, ${states} }`);
const withSpec = (key: string, spec: string) =>
  withBlock(`parts: { ...acmeSelect.$block.parts, ${key}: ${spec} }`);
const withHandle = (key: string, fields: string) =>
  `{ ...acmeSelect, ${key}: { ...acmeSelect.${key}, ${fields} } }`;

type Extension = Readonly<
  Record<
    string,
    Readonly<Record<"className", string>> &
      Readonly<Record<"is" | "not" | "when", Readonly<Record<string, unknown>>>>
  >
> & {
  readonly $extension: Readonly<Record<"blockParts" | "parts" | "states", object>>;
};

const extensionOf = async (expression: string) => (await valueOf(expression)) as Extension;

/** The value of an expression in the root entry, for what needs no build. */
const run = (expression: string) => runExpression(expression, runtimeEntries[0][1]) as Extension;
const acmeSelect = run("acmeSelect");

const northwind = (base: string) => `extendParts(${base}, {
  trigger: { states: ["northwindLoading"] },
  northwindBadge: { className: "northwind-select__badge", states: ["open"] },
}, { states: { northwindLoading: { selector: '[aria-busy="true"]' } } })`;

const northwindValue = {
  $extension: {
    block: "acme-select",
    blockParts: { trigger: { states: ["northwindLoading"] } },
    parts: {
      northwindBadge: {
        className: "northwind-select__badge",
        states: ["open"],
      },
    },
    states: { northwindLoading: { selector: '[aria-busy="true"]' } },
    version: 1,
  },
  northwindBadge: {
    block: "acme-select",
    className: "northwind-select__badge",
    is: { open: '&[data-state="open"]' },
    key: "northwindBadge",
    kind: "dx-styles/part",
    not: { open: '&:not([data-state="open"])' },
    selector: ".northwind-select__badge",
    version: 1,
    when: { open: '.northwind-select__badge[data-state="open"]' },
  },
  trigger: {
    block: "acme-select",
    className: "acme-select__trigger",
    is: {
      northwindLoading: '&[aria-busy="true"]',
      open: '&[data-state="open"]',
      size: {
        any: '&:is([data-size="small"], [data-size="large"])',
        large: '&[data-size="large"]',
        small: '&[data-size="small"]',
      },
    },
    key: "trigger",
    kind: "dx-styles/part",
    not: {
      northwindLoading: '&:not([aria-busy="true"])',
      open: '&:not([data-state="open"])',
      size: {
        any: '&:not(:is([data-size="small"], [data-size="large"]))',
        large: '&:not([data-size="large"])',
        small: '&:not([data-size="small"])',
      },
    },
    selector: ".acme-select__trigger",
    version: 1,
    when: {
      northwindLoading: '.acme-select__trigger[aria-busy="true"]',
      open: '.acme-select__trigger[data-state="open"]',
      size: {
        any: '.acme-select__trigger:is([data-size="small"], [data-size="large"])',
        large: '.acme-select__trigger[data-size="large"]',
        small: '.acme-select__trigger[data-size="small"]',
      },
    },
  },
};

describe("an extension", () => {
  it("is a literal of its declaration and a handle for each part that it lists", async () => {
    expect(await valueOf(northwind("acmeSelect"))).toStrictEqual(northwindValue);
  });

  it("may add nothing", async () => {
    expect(await valueOf("extendParts(acmeSelect, {})")).toStrictEqual({
      $extension: {
        block: "acme-select",
        blockParts: {},
        parts: {},
        states: {},
        version: 1,
      },
    });
  });

  it("gives a new part without a className a class of the block", async () => {
    const value = await extensionOf(
      "extendParts(acmeSelect, { northwindBadge: { localStates: { side: true } } })",
    );

    expect(value.northwindBadge).toMatchObject({
      className: "acme-select__northwind-badge",
      is: { side: "&[data-side]" },
      when: { side: ".acme-select__northwind-badge[data-side]" },
    });
    expect(value.$extension).toMatchObject({
      blockParts: {},
      parts: { northwindBadge: { localStates: { side: true } } },
    });
  });

  it("puts a state of the block and a local one on a part of the block", async () => {
    const value = await extensionOf(
      'extendParts(acmeSelect, { trigger: { states: ["busy"], localStates: { northwindTone: ["calm", "loud"] } } })',
    );

    expect(Object.keys(value.trigger.is)).toEqual(["open", "size", "busy", "northwindTone"]);
    expect(value.trigger).toMatchObject({
      is: {
        busy: '&[aria-busy="true"]',
        northwindTone: { loud: '&[data-northwind-tone="loud"]' },
      },
      not: { busy: '&:not([aria-busy="true"])' },
      when: { busy: '.acme-select__trigger[aria-busy="true"]' },
    });
    expect(value.$extension).toMatchObject({
      blockParts: {
        trigger: {
          localStates: { northwindTone: ["calm", "loud"] },
          states: ["busy"],
        },
      },
      parts: {},
      states: {},
    });
  });

  it("copies the selectors of the block", async () => {
    const block = withHandle("trigger", 'is: { size: { any: "&.any" }, open: "&.copied" }');

    expect(
      (await extensionOf(`extendParts(${block}, { trigger: { states: ["open", "busy"] } })`))
        .trigger.is,
    ).toStrictEqual({ busy: '&[aria-busy="true"]', open: "&.copied", size: { any: "&.any" } });
  });

  it("finds names of Object.prototype only where the block has them", async () => {
    const value = await extensionOf(
      'extendParts(acmeSelect, { toString: { states: ["constructor"] }, constructor: { states: ["valueOf"] } }, { states: { valueOf: true } })',
    );

    expect(value).toHaveProperty("toString.className", "acme-select__to-string");
    expect(value).toHaveProperty("toString.is", {
      constructor: "&[data-constructor]",
    });
    expect(value.constructor).toMatchObject({
      className: "acme-select__constructor",
      is: { valueOf: "&[data-value-of]" },
    });
  });

  it("does not publish a state that the block has alike", async () => {
    const value = await extensionOf(
      `extendParts(acmeSelect, { trigger: { states: ["busy", "side", "mine"] } }, {
        states: { busy: { selector: '[aria-busy="true"]' }, mine: true, open: { attribute: "data-state", value: "open" }, side: { values: ["top", "bottom"] } },
      })`,
    );

    expect(value.$extension.states).toStrictEqual({ mine: true });
    expect(value.trigger.is).toMatchObject({
      busy: '&[aria-busy="true"]',
      mine: "&[data-mine]",
    });
  });

  it("may repeat a state that the part has", async () => {
    const value = await extensionOf(
      'extendParts(acmeSelect, { trigger: { states: ["open"], localStates: { size: ["small", "large"] } } })',
    );

    expect<unknown>(value.trigger).toStrictEqual(acmeSelect.trigger);
    expect(value.$extension.blockParts).toStrictEqual({
      trigger: { localStates: { size: ["small", "large"] }, states: ["open"] },
    });
  });

  it("holds no field that is undefined", async () => {
    const value = await extensionOf(
      'extendParts(acmeSelect, { trigger: { className: undefined, states: ["mine"], localStates: undefined }, northwindBadge: { className: undefined } }, { states: { mine: { attribute: undefined, value: "yes" } } })',
    );

    expect<unknown>(value.$extension).toStrictEqual({
      block: "acme-select",
      blockParts: { trigger: { states: ["mine"] } },
      parts: { northwindBadge: {} },
      states: { mine: { value: "yes" } },
      version: 1,
    });
    expect(await valueOf("extendParts(acmeSelect, {}, { states: undefined })")).toStrictEqual(
      await valueOf("extendParts(acmeSelect, {})"),
    );
  });
});

describe("a block that another version has built", () => {
  // What an extension does not use may have any form.
  for (const [label, block] of Object.entries({
    "a class that is no text": withHandle("note", 'kind: "dx-styles/host-part", className: ["a"]'),
    "a field of a part": withHandle("note", 'match: ".x"'),
    "a field of the declaration of a part": withSpec("note", '{ slot: "x" }'),
    "a form of the declaration of a part": withSpec("note", "true"),
    "a form of a state": withStates('density: { values: ["a"], fallback: "a" }'),
    "a kind of part": '{ ...acmeSelect, note: { kind: "dx-styles/host-part" } }',
    "a version of a part": withHandle("note", "version: 2"),
    "the mark of an internal block": withBlock("internal: true"),
  })) {
    it(`may have ${label} that the extension does not use`, async () => {
      expect(await valueOf(northwind(block))).toStrictEqual(northwindValue);
    });
  }

  it("gives the texts of its states as they are", async () => {
    const states = `{
      ...acmeSelect.$block.states,
      later: { selector: ":later-pseudo([object a])" },
      is_Later: { attribute: "xlink:Href", values: [":read-only", " a"] },
      pressed: { attribute: "aria-pressed" },
    }`;
    const names = '["later", "is_Later", "pressed"]';

    for (const [spec, is] of [
      ["{}", {}],
      [`{ states: ${names} }`, { is_Later: "&.a", later: "&.b", pressed: "&.c" }],
    ] as const) {
      const parts = `{ ...acmeSelect.$block.parts, root: ${spec} }`;
      const root = `{ ...acmeSelect.root, is: ${JSON.stringify(is)} }`;
      const block = `{ ...${withBlock(`states: ${states}, parts: ${parts}`)}, root: ${root} }`;
      const value = await extensionOf(
        `extendParts(${block}, { northwindBadge: { states: ${names} }, root: { states: ["busy"] } })`,
      );

      expect(value.northwindBadge.is).toStrictEqual({
        is_Later: {
          " a": '&[xlink:Href=" a"]',
          ":read-only": '&[xlink:Href=":read-only"]',
          any: '&:is([xlink:Href=":read-only"], [xlink:Href=" a"])',
        },
        later: "&:later-pseudo([object a])",
        pressed: "&[aria-pressed]",
      });
      expect(value.root.is).toStrictEqual({ ...is, busy: '&[aria-busy="true"]' });
    }
  });
});

describe("an extension under each strategy of evaluation", () => {
  const packageOf = (name: string, code: string) => ({
    [`${name}/index.js`]: code,
    [`${name}/package.json`]: JSON.stringify({
      exports: "./index.js",
      name,
      type: "module",
    }),
  });
  const packages = {
    ...packageOf("acme", `export const select = ${JSON.stringify(acmeSelect)};`),
    ...packageOf("contoso", 'export { select } from "acme";'),
    ...packageOf("northwind", `export const northwindSelect = ${JSON.stringify(northwindValue)};`),
  };

  for (const strategy of ["static", "hybrid"] as const) {
    for (const [label, from, base] of [
      ["a named export of a package", "acme", "select"],
      ["a block that a second package exports by name", "contoso", "select"],
      ["a spread copy", "acme", "{ ...select }"],
      ["a constant of the module", "acme", "copy"],
    ]) {
      it(`is a literal over ${label}, with ${strategy}`, async () => {
        const { code } = await buildModule(
          [
            'import { extendParts } from "dx-styles";',
            `import { select } from "${from}";`,
            ...(base === "copy" ? ["const copy = select;"] : []),
            `export const value = ${northwind(base)};`,
          ].join("\n"),
          strategy,
          packages,
        );

        expect(readLiteral(code)).toStrictEqual(northwindValue);
        expect(code).not.toContain("import ");
      });
    }

    it(`gives its handles to the styles of its own library, with ${strategy}`, async () => {
      const select =
        'export const select = defineParts("acme-select", { trigger: { states: ["open"] } }, { states: { open: true } });';
      const extension = `export const northwindSelect = ${northwind("select")};`;
      const style = [
        "export const card = css({",
        "  [northwindSelect.trigger.is.open]: { opacity: 1 },",
        '  [northwindSelect.trigger.is.northwindLoading]: { cursor: "progress" },',
        '  [`${northwindSelect.northwindBadge.selector} &`]: { color: "red" },',
        "});",
      ].join("\n");
      const imported = (names: string, from = "dx-styles") =>
        `import { ${names} } from "${from}";\n`;

      for (const [module, files] of [
        [`${imported("css, defineParts, extendParts")}${select}\n${extension}\n${style}`, {}],
        [
          `${imported("css")}${imported("northwindSelect", "./northwind")}${style}`,
          {
            "../northwind.ts": `${imported("extendParts")}${imported("select", "./select")}${extension}`,
            "../select.ts": `${imported("defineParts")}${select}`,
          },
        ],
      ] as const) {
        const { cssText } = await buildModule(module, strategy, files, {
          classNameSlug: "[title]",
        });

        expect(cssText.trim()).toBe(
          [
            ".card[data-open]{opacity:1;}",
            '.card[aria-busy="true"]{cursor:progress;}',
            ".northwind-select__badge .card{color:red;}",
          ].join(""),
        );
      }
    });

    it(`gives its handles to an application, alone and joined with the block, with ${strategy}`, async () => {
      const { cssText } = await buildModule(
        [
          'import { css } from "dx-styles";',
          'import { select } from "acme";',
          'import { northwindSelect } from "northwind";',
          "const parts = { ...select, ...northwindSelect };",
          "export const card = css({",
          '  [northwindSelect.trigger.is.open]: { color: "red" },',
          '  [northwindSelect.trigger.not.northwindLoading]: { color: "green" },',
          '  [`${northwindSelect.northwindBadge.selector} &`]: { color: "blue" },',
          '  [parts.trigger.is.northwindLoading]: { color: "navy" },',
          '  [parts.note.is.side.start]: { color: "teal" },',
          "});",
        ].join("\n"),
        strategy,
        packages,
        { classNameSlug: "[title]" },
      );

      expect(cssText.trim()).toBe(
        [
          '.card[data-state="open"]{color:red;}',
          '.card:not([aria-busy="true"]){color:green;}',
          ".northwind-select__badge .card{color:blue;}",
          '.card[aria-busy="true"]{color:navy;}',
          '.card[data-side="start"]{color:teal;}',
        ].join(""),
      );
    });
  }
});

describe("the next build of an extension on a minor of its block", () => {
  /** The published block, with what the minor adds. */
  const blockWith = (parts: string, states: string) =>
    `defineParts("acme-select", { root: {}, ${parts} }, { states: { open: true, ${states} } })`;
  const busy = '{ attribute: "aria-busy", value: "true" }';
  const extensionOn = (block: string, extension: string) =>
    run(`extendParts(${block}, ${extension})`);
  const before = blockWith("trigger: {}", "");
  const withBadge = blockWith('trigger: {}, badge: { states: ["open"] }', "");
  const withBusy = blockWith('trigger: { states: ["busy"] }', `busy: ${busy}`);

  it("stops where both add a part, if the extension gives its part a class", () => {
    const extension = '{ badge: { className: "northwind-badge" } }';

    expect(extensionOn(before, extension).badge.className).toBe("northwind-badge");
    expect(() => extensionOn(withBadge, extension)).toThrow(
      'part "badge" has a className, but the block "acme-select" has that part already.',
    );
  });

  it("stops where both define a state in two ways, or read one attribute on a part", () => {
    const own = '{ trigger: { states: ["busy"] } }, { states: { busy: true } }';
    const onAttribute = `{ trigger: { states: ["northwindLoading"] } }, { states: { northwindLoading: ${busy} } }`;

    extensionOn(before, own);
    extensionOn(before, onAttribute);
    expect(() => extensionOn(withBusy, own)).toThrow('defines the state "busy", which the block');
    expect(() => extensionOn(withBusy, onAttribute)).toThrow(
      'has the states "busy" and "northwindLoading", which one value of aria-busy may both match.',
    );
  });

  it("is the same with prefixed names and a state on a selector", () => {
    const extension = `{ northwindBadge: {}, trigger: { states: ["northwindLoading"] } }, {
      states: { northwindLoading: { selector: '[aria-busy="true"]' } },
    }`;
    const built = extensionOn(before, extension);

    expect(extensionOn(withBadge, extension)).toStrictEqual(built);
    expect(extensionOn(withBusy, extension)).toMatchObject({
      $extension: built.$extension,
      northwindBadge: built.northwindBadge,
      trigger: {
        is: {
          busy: '&[aria-busy="true"]',
          northwindLoading: '&[aria-busy="true"]',
        },
      },
    });
  });

  it("no longer publishes a state that the block now has alike", () => {
    const extension = `{ trigger: { states: ["busy"] } }, { states: { busy: ${busy} } }`;
    const { $extension, ...handles } = extensionOn(before, extension);

    expect($extension.states).toStrictEqual({
      busy: { attribute: "aria-busy", value: "true" },
    });
    expect<unknown>(extensionOn(withBusy, extension)).toStrictEqual({
      ...handles,
      $extension: { ...$extension, states: {} },
    });
  });
});

describe("a wrong block", () => {
  for (const [base, value] of [
    ["undefined", "undefined"],
    ['"acme-select"', '"acme-select"'],
    ["acmeSelect.trigger", "an object"],
    ["{ ...acmeSelect, $block: undefined }", "an object"],
  ]) {
    itFails(
      `extendParts(${base}, {})`,
      `dx-styles extendParts() argument 1 is ${value}. Pass a block, the result of defineParts().`,
    );
  }

  const extension = `{ $extension: { version: 1, block: "acme-select", states: {}, parts: {}, blockParts: {} } }`;

  for (const base of [extension, `{ ...acmeSelect, ...${extension} }`]) {
    itFails(
      `extendParts(${base}, {})`,
      "dx-styles extendParts() argument 1 holds an extension. Pass the block alone, the result of defineParts(). For a state of a part that an extension has added, write its selector in the style.",
    );
  }

  const differs = (key: string) =>
    `dx-styles extendParts() argument 1 differs from the block "acme-select" at "${key}". Pass the result of defineParts() as it is.`;

  for (const [base, key] of [
    ["{ $block: acmeSelect.$block, root: acmeSelect.root }", "trigger"],
    ["{ ...acmeSelect, note: undefined }", "note"],
    ["{ ...acmeSelect, extra: acmeSelect.root }", "extra"],
    ['{ ...acmeSelect, extra: { ...acmeSelect.root, key: "extra" } }', "extra"],
    ["{ ...acmeSelect, note: acmeSelect.trigger }", "note"],
    [withHandle("note", 'block: "acme-menu"'), "note"],
  ]) {
    itFails(`extendParts(${base}, { label: {} })`, differs(key));
  }

  // The handle that an extension has for the part, and the one of an older block.
  for (const states of [
    '...acmeSelect.trigger.is, loading: "&[data-loading]"',
    'open: "&[open]"',
  ]) {
    itFails(
      `extendParts(${withHandle("trigger", `is: { ${states} }`)}, { trigger: {} })`,
      differs("trigger"),
    );
  }
});

describe("a block with something that this version cannot read", () => {
  const unreadable = (what: string) =>
    `dx-styles extendParts() argument 1 holds ${what}, which this version of dx-styles does not know. Another version built it: update dx-styles, or build both packages with one version.`;
  const listed = '{ trigger: { states: ["busy"] } }';

  for (const [block, what] of [
    [withBlock("version: 2, host: true"), "a block with version 2"],
    [withBlock("host: true"), 'a block with the field "host"'],
    ["{ ...acmeSelect, $host: {} }", 'a block with the field "$host"'],
    [withHandle("trigger", "version: 2"), 'the part "trigger" with version 2'],
    [withHandle("trigger", 'match: ".x"'), 'the part "trigger" with the field "match"'],
    [
      withHandle("trigger", 'kind: "dx-styles/host-part"'),
      'the part "trigger" with the kind "dx-styles/host-part"',
    ],
    [withSpec("trigger", '{ slot: "x" }'), 'the part "trigger" with the field "slot"'],
    ...["true", "null", "[]", '{"states":{"open":{}}}', '{"localStates":null}'].map((spec) => [
      withSpec("trigger", spec),
      `the part "trigger" with the form ${spec}`,
    ]),
    [
      withStates('open: { value: "a", fallback: "a" }'),
      'the state "open" with the form {"value":"a","fallback":"a"}',
    ],
    [
      withSpec("trigger", "{ localStates: { size: { values: [1] } } }"),
      'the state "size" with the form {"values":[1]}',
    ],
  ]) {
    itFails(`extendParts(${block}, ${listed})`, unreadable(what));
  }

  const later = withStates('density: { selector: ":hover", fallback: "a" }');
  const density = unreadable(
    'the state "density" with the form {"selector":":hover","fallback":"a"}',
  );

  itFails(`extendParts(${later}, { northwindBadge: { states: ["density"] } })`, density);
  itFails(`extendParts(${later}, {}, { states: { density: true } })`, density);

  for (const entry of [
    "{ selector: [] }",
    '{ selector: ":hover", attribute: "data-a" }',
    "{ attribute: 1 }",
    "{ values: [] }",
    '{ value: "a", values: ["a"] }',
    "{ value: 1 }",
    "{}",
    "false",
  ]) {
    itFails(
      `extendParts(${withStates(`density: ${entry}`)}, { note: { states: ["density"] } })`,
      'holds the state "density" with the form ',
    );
  }

  it("keeps the reason as the cause", () => {
    for (const [, entry] of runtimeEntries) {
      let error: unknown;

      try {
        runExpression(`extendParts(${later}, { note: { states: ["density"] } })`, entry);
      } catch (thrown) {
        error = thrown;
      }

      expect((error as Error).cause).toMatchObject({
        message: expect.stringContaining('state "density" has an unknown key "fallback"') as string,
      });
    }
  });
});

describe("a wrong part or state of an extension", () => {
  for (const [names, name] of [
    ['["opne"]', '"opne"'],
    ['["toString"]', '"toString"'],
    ['[["busy"]]', "an array"],
  ]) {
    itFails(
      `extendParts(acmeSelect, { trigger: { states: ${names} } })`,
      `dx-styles extendParts() part "trigger" lists the state ${name}, which neither the option states nor the block has.`,
    );
  }

  for (const open of ["true", '["open"]', '{ attribute: "data-state", values: ["open"] }']) {
    itFails(
      `extendParts(acmeSelect, {}, { states: { open: ${open} } })`,
      'dx-styles extendParts() defines the state "open", which the block "acme-select" defines in another way. Give your state another name.',
    );
  }

  const taken = (key: string, name: string) =>
    `dx-styles extendParts() part "${key}" gets the state "${name}", but the block has another state of that name on it. Rename yours, or leave it out.`;

  itFails('extendParts(acmeSelect, { note: { states: ["side"] } })', taken("note", "side"));
  itFails(
    'extendParts(acmeSelect, { trigger: { states: ["size"] } }, { states: { size: true } })',
    taken("trigger", "size"),
  );
  itFails(
    "extendParts(acmeSelect, { trigger: { localStates: { open: true } } })",
    taken("trigger", "open"),
  );

  const overlap = (key: string, states: string, attribute: string) =>
    `dx-styles extendParts() part "${key}" has the states ${states}, which one value of ${attribute} may both match. Give each values that the other does not have, or remove one of them.`;

  itFails(
    'extendParts(acmeSelect, { trigger: { states: ["shown"] } }, { states: { shown: { attribute: "data-state", value: "open" } } })',
    `${overlap("trigger", '"open" and "shown"', "data-state")} The block has "open" there: if you have published "shown", write it with a selector.`,
  );
  const list =
    'extendParts(acmeSelect, { trigger: { states: ["shut"] } }, { states: { shut: { attribute: "data-state", values: ["open", "shut"] } } })';

  itFails(list, overlap("trigger", '"open" and "shut"', "data-state"));

  it("offers no selector in place of a list of values, which has a handle for each", () => {
    expect(() => run(list)).toThrow(/remove one of them\.$/u);
  });

  // The definition of the block counts, which reads the attribute.
  const both =
    'extendParts(acmeSelect, { note: { states: ["busy", "loading"] } }, { states: { busy: { selector: \'[aria-busy="true"]\' }, loading: { attribute: "aria-busy", value: "true" } } })';

  itFails(both, overlap("note", '"busy" and "loading"', "aria-busy"));

  it("names no state of the block where the call lists both", () => {
    expect(() => run(both)).toThrow(/remove one of them\.$/u);
  });

  itFails(
    'extendParts(acmeSelect, { trigger: { className: "northwind-trigger" } })',
    'dx-styles extendParts() part "trigger" has a className, but the block "acme-select" has that part already. Remove the className, or rename your part.',
  );
  itFails(
    'extendParts({ $block: { version: 1, name: "acme-item", states: {}, parts: {} } }, { root: {} })',
    'dx-styles extendParts() adds the part "root", but only defineParts() declares it. Give your part another key.',
  );
  itFails(
    'extendParts(acmeSelect, { northwindLabel: { className: "acmelabel" } })',
    'dx-styles extendParts() parts "label" and "northwindLabel" both have the class acmelabel. Rename one, or give it a className.',
  );
  itFails(
    'extendParts(acmeSelect, { a: { className: "northwind-a" }, b: { className: "northwind-a" } })',
    'dx-styles extendParts() parts "a" and "b" both have the class northwind-a.',
  );

  // The rules of `defineParts()` hold, under the name of this call.
  for (const [rest, message] of [
    ["", " argument 2 is undefined. Write an object."],
    [", {}, []", " argument 3 is an array. Write an object."],
    [', {}, { name: "northwind" }', ' has an unknown option "name". Known options: states.'],
    [", {}, { states: [] }", ' option "states" is an array. Write an object.'],
    [", {}, { states: { On: true } }", ' has the state name "On".'],
    [", {}, { states: { on: {} } }", ' state "on" is none of the forms of a state.'],
    [
      ', {}, { states: { on: { selector: ":later-pseudo(a)" } } }',
      ' state "on" has the selector ":later-pseudo(a)".',
    ],
    [", { Badge: {} }", ' has the part key "Badge".'],
    [", { badge: null }", ' part "badge" is null. Write an object.'],
    [', { trigger: { clas: "a" } }', ' part "trigger" has an unknown key "clas".'],
    [', { badge: { className: "a b" } }', ' part "badge" has the class "a b"'],
    [', { trigger: { states: "open" } }', ' part "trigger" has the states "open". Write a list'],
    [", { trigger: { localStates: [] } }", ' part "trigger" key "localStates" is an array.'],
    [
      ', { trigger: { localStates: { on: { value: "any" } } } }',
      ' part "trigger" state "on" has the value "any".',
    ],
    [
      ', { badge: { states: ["busy"], localStates: { busy: true } } }',
      ' part "badge" lists the state "busy" and has a local state of that name.',
    ],
  ]) {
    itFails(`extendParts(acmeSelect${rest})`, `dx-styles extendParts()${message}`);
  }
});
