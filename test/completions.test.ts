import { describe, expect, it } from "bun:test";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import ts from "typescript";

/**
 * Regression tests for https://github.com/dx-styles/dx-styles/issues/26.
 *
 * Editors drive IntelliSense through the TypeScript language service, so these
 * tests query it directly instead of asserting on type shapes. Two failure
 * modes are covered:
 *
 * 1. `String` members leaking into object literals. Any `string & { brand }`
 *    member of `StylePart` is an object type whose apparent type is `String`,
 *    so TypeScript offers `charAt`, `blink`, and friends as style properties.
 * 2. Falling back to the global identifier list, which is what happens when the
 *    contextual type has no known keys at all.
 */

const projectRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
const probeFileName = join(projectRoot, "__completions_probe__.ts");
const MARKER = "/*|*/";

// TypeScript normalizes root file names to forward slashes before calling the
// host, while path.join emits backslashes on Windows — a strict string
// comparison would silently drop the virtual probe from the program there.
function isProbePath(fileName: string): boolean {
  return (
    fileName.replaceAll("\\", "/").toLowerCase() ===
    probeFileName.replaceAll("\\", "/").toLowerCase()
  );
}

const IMPORTS = `import { createRecipeStyleHandles, createSlotRecipeStyleHandles, css, defineParts, extendParts, recipe, slotRecipe } from "./src/index";\n`;

const compilerOptions: ts.CompilerOptions = {
  jsx: ts.JsxEmit.ReactJSX,
  lib: ["lib.es2023.d.ts", "lib.dom.d.ts"],
  module: ts.ModuleKind.ESNext,
  moduleResolution: ts.ModuleResolutionKind.Bundler,
  noEmit: true,
  skipLibCheck: true,
  strict: true,
  target: ts.ScriptTarget.ES2022,
};

let probeText = "";
let probeVersion = 0;

const host: ts.LanguageServiceHost = {
  fileExists: (fileName) => ts.sys.fileExists(fileName),
  getCompilationSettings: () => compilerOptions,
  getCurrentDirectory: () => projectRoot,
  getDefaultLibFileName: (options) => ts.getDefaultLibFilePath(options),
  getDirectories: (directoryName) => ts.sys.getDirectories(directoryName),
  getScriptFileNames: () => [probeFileName],
  getScriptSnapshot: (fileName) => {
    if (isProbePath(fileName)) {
      return ts.ScriptSnapshot.fromString(probeText);
    }

    return existsSync(fileName)
      ? ts.ScriptSnapshot.fromString(readFileSync(fileName, "utf8"))
      : undefined;
  },
  getScriptVersion: (fileName) =>
    isProbePath(fileName) ? String(probeVersion) : "1",
  readDirectory: (path, extensions, exclude, include, depth) =>
    ts.sys.readDirectory(path, extensions, exclude, include, depth),
  readFile: (path, encoding) => ts.sys.readFile(path, encoding),
};

const service = ts.createLanguageService(host, ts.createDocumentRegistry());

function setProbe(body: string): number {
  const source = IMPORTS + body;

  probeText = source.replace(MARKER, "");
  probeVersion += 1;

  return source.indexOf(MARKER);
}

function completionsAt(body: string): string[] {
  const offset = setProbe(body);

  if (offset === -1) {
    throw new Error(`Probe is missing the ${MARKER} marker.`);
  }

  const completions = service.getCompletionsAtPosition(probeFileName, offset, {});

  return completions?.entries.map((entry) => entry.name) ?? [];
}

function diagnosticsFor(body: string): string[] {
  setProbe(body);

  return service
    .getSemanticDiagnostics(probeFileName)
    .map((diagnostic) => ts.flattenDiagnosticMessageText(diagnostic.messageText, " "));
}

/** Members of `String` that a `string & { brand }` union member leaks. */
const STRING_MEMBERS = [
  "blink",
  "charAt",
  "concat",
  "endsWith",
  "fontcolor",
  "padStart",
  "substr",
  "toLowerCase",
];

/** Properties every editor should offer inside a style object. */
const CSS_PROPERTIES = [
  "alignItems",
  "backgroundColor",
  "color",
  "display",
  "gridTemplateColumns",
  "padding",
];

/** Present only when TypeScript gave up and listed globals instead. */
const GLOBAL_FALLBACK_MARKER = "AbortController";

const overParts = (variant: string) =>
  `const list = defineParts("acme-list", { root: {}, item: {} });
slotRecipe({ parts: list, slots: ["fade"], variants: { size: { small: { ${variant} } } } });`;

const inVariant = (variant: string) =>
  `slotRecipe({ slots: ["root", "title"], variants: { size: { small: { ${variant} } } } });`;

const KEY_POSITIONS: Record<string, string> = {
  "css()": `css({ ${MARKER} });`,
  'css() inside "&:hover"': `css({ "&:hover": { ${MARKER} } });`,
  "css() inside @media": `css({ "@media (min-width: 0)": { ${MARKER} } });`,
  "recipe() base": `recipe({ base: { ${MARKER} } });`,
  "recipe() variant value": `recipe({ variants: { size: { small: { ${MARKER} } } } });`,
  "slotRecipe() slot base": `slotRecipe<"root">({ base: { root: { ${MARKER} } } });`,
  "slotRecipe() variant value": inVariant(`title: { ${MARKER} }`),
  "slotRecipe() variant value of a part": overParts(`item: { ${MARKER} }`),
};

describe("style object completions", () => {
  for (const [label, body] of Object.entries(KEY_POSITIONS)) {
    describe(label, () => {
      it("offers CSS properties", () => {
        const names = completionsAt(body);

        for (const property of CSS_PROPERTIES) {
          expect(names).toContain(property);
        }
      });

      it("does not leak String members", () => {
        const names = completionsAt(body);
        const leaked = STRING_MEMBERS.filter((member) => names.includes(member));

        expect(leaked).toEqual([]);
      });

      it("does not fall back to global identifiers", () => {
        expect(completionsAt(body)).not.toContain(GLOBAL_FALLBACK_MARKER);
      });
    });
  }

  it("offers the $rtl and $noflip markers", () => {
    const names = completionsAt(`css({ ${MARKER} });`);

    expect(names).toContain("$rtl");
    expect(names).toContain("$noflip");
  });

  it("offers the slots, the parts and the private slots in a variant", () => {
    expect(completionsAt(inVariant(MARKER)).sort()).toEqual(["root", "title"]);
    expect(completionsAt(overParts(MARKER)).sort()).toEqual(["fade", "item", "root"]);
  });

  it("offers the parts alone in variantAttributes", () => {
    const body = overParts("").replace("slots:", `variantAttributes: ["${MARKER}"], slots:`);

    expect(completionsAt(body).sort()).toEqual(["item", "root"]);
  });

  it("offers CSS values, not globals, in value position", () => {
    const names = completionsAt(`css({ display: ${MARKER} });`);

    expect(names).toContain('"flex"');
    expect(names).toContain('"grid"');
    expect(names).toContain('"block"');
  });
});

describe("style handle completions", () => {
  const variants = "variants: { size: { sm: {}, lg: {} }, tone: { brand: {} } }";
  const button = `createRecipeStyleHandles(recipe({ base: {}, ${variants} }))`;
  const card = `createSlotRecipeStyleHandles(slotRecipe({ slots: ["root", "title"], ${variants} }))`;
  const offered: Record<string, readonly string[]> = {
    [`${button}.variants.`]: ["size", "tone"],
    [`${button}.variants.size.`]: ["lg", "sm"],
    [`${card}.slots.`]: ["root", "title"],
    [`${card}.variants.`]: ["size", "tone"],
    [`${card}.variants.size.`]: ["lg", "sm"],
    [`${card}.variants.size.sm.`]: ["root", "title"],
  };

  for (const [body, names] of Object.entries(offered)) {
    it(`offers ${names.join(" and ")} after ${body.slice(body.lastIndexOf(")") + 1)}`, () => {
      expect(completionsAt(body + MARKER).sort()).toEqual([...names]);
    });
  }
});

describe("the comments of parts and states", () => {
  const blocks = `const select = defineParts(
    "acme-select",
    {
      /** The list. */
      popup: {
        localStates: {
          /** Close to its end. */
          low: true,
        },
        states: ["open", "side"],
      },
      /** The button. */
      root: { states: ["open"] },
    },
    {
      states: {
        /** It shows. */
        open: true,
        /** Where it stands. */
        side: ["top", "bottom"],
      },
    },
  );
  const more = extendParts(
    select,
    {
      /** The list with an arrow. */
      popup: { states: ["busy"] },
    },
    {
      states: {
        /** It loads. */
        busy: true,
      },
    },
  );`;
  const comments: Record<string, string> = {
    "more.popup": "The list with an arrow.",
    "more.popup.is.busy": "It loads.",
    "more.popup.is.side": "Where it stands.",
    "select.popup": "The list.",
    "select.popup.not.side": "Where it stands.",
    "select.popup.when.low": "Close to its end.",
    "select.root": "The button.",
    "select.root.is.open": "It shows.",
  };

  function commentOn(handle: string, module: string): string {
    const offset = setProbe(`${module}\n${handle}${MARKER};`);
    const info = service.getQuickInfoAtPosition(probeFileName, offset - 1);

    return ts.displayPartsToString(info?.documentation);
  }

  for (const [body, comment] of Object.entries(comments)) {
    it(`show on ${body}`, () => {
      expect(commentOn(body, blocks)).toBe(comment);
    });
  }

  it("show through the declarations of a library as the guide says", () => {
    const directory = join(projectRoot, ".tmp", "completions");
    mkdirSync(directory, { recursive: true });
    writeFileSync(
      join(directory, "states.ts"),
      "export const states = {\n  /** It shows. */\n  open: true,\n} as const;",
    );
    setProbe(`import type { Block } from "./src/index";
import { states } from "./.tmp/completions/states";
const parts = {
  /** The list. */
  popup: { states: ["open"] },
} as const;
export const inferred = defineParts("acme-select", parts, { states });
export const annotated: Block<"acme-select", typeof states, typeof parts> = inferred;`);
    const [{ text }] = service.getEmitOutput(probeFileName, true, true).outputFiles;

    // TypeScript writes the comments of the module itself, and not those of an imported vocabulary.
    expect(commentOn("inferred.popup", text)).toBe("The list.");
    expect(commentOn("inferred.popup.is.open", text)).toBe("");
    expect(commentOn("annotated.popup", text)).toBe("The list.");
    expect(commentOn("annotated.popup.is.open", text)).toBe("It shows.");
  });
});

describe("style object stays open for authoring", () => {
  const accepted: Record<string, string> = {
    "CSS custom properties": `css({ "--brand": "red" });`,
    "at-rules": `css({ "@media (min-width: 0)": { color: "red" } });`,
    "composing a previous css() result": `const base = css({ color: "red" }); css(base, { padding: 4 });`,
    "fallback value arrays": `css({ color: ["red", "var(--brand)"] });`,
    "nested selectors": `css({ "&:hover": { color: "red" } });`,
    "numeric lengths": `css({ minHeight: 40, padding: 4, zIndex: 1 });`,
    "properties csstype does not know": `css({ paddingStart: 4 });`,
    "the $rtl marker": `css({ $rtl: true, paddingLeft: "8px" });`,
  };

  for (const [label, body] of Object.entries(accepted)) {
    it(`accepts ${label}`, () => {
      expect(diagnosticsFor(body)).toEqual([]);
    });
  }
});

describe("style object still rejects what the runtime throws on", () => {
  const rejected: Record<string, string> = {
    "a boolean value on a real property": `css({ color: true });`,
    "an arbitrary class-name string": `css("not-a-dx-class");`,
    "the $rtl marker set to false": `css({ $rtl: false });`,
  };

  for (const [label, body] of Object.entries(rejected)) {
    it(`rejects ${label}`, () => {
      expect(diagnosticsFor(body).length).toBeGreaterThan(0);
    });
  }
});
