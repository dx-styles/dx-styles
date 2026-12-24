import { describe, expect, test } from "vitest";

import { classOf, cssOf, inFrameAsync, property } from "./cascade-frame";
import type { Frame } from "./render";

// Kits built on kits with cascade.after, built by WyW with preserveModules and this checkout's
// processors, read in every engine of the runner. The pages read the order through one custom
// property per pair of measured layers, which only those two layers' rules set to their own index,
// on one element that carries each kit's theme and component classes.

/** The layers whose order the chain and diamond kits measure, by index. */
const CHAIN = [
  "acme.themes",
  "acme.components",
  "northwind.themes",
  "northwind.components",
  "contoso.themes",
  "contoso.components",
  "globex.themes",
  "globex.components",
];
const VENDOR = ["vendor.acme.themes", "vendor.acme.components", "vendor.northwind.themes", "vendor.northwind.components"];
const TAILWIND = [
  "base",
  "components",
  "utilities",
  "components.acme.themes",
  "components.acme.components",
  "northwind.themes",
  "northwind.components",
];

const sheetOf = (kit: string) => cssOf(`kit-${kit}`);
const classesOf = (kit: string) => `${classOf(`kit-${kit}`, "theme")} ${classOf(`kit-${kit}`, "box")}`;

function permutations<T>(items: readonly T[]): T[][] {
  if (items.length <= 1) return [[...items]];
  return items.flatMap((item, index) =>
    permutations([...items.slice(0, index), ...items.slice(index + 1)]).map((rest) => [item, ...rest]),
  );
}

/** The winner of each pair of the given layers, as `"<lower>|<higher>": winner`. */
function winners(frame: Frame, universe: readonly string[], layers: readonly string[]): Record<string, string> {
  const style = frame.window.getComputedStyle(frame.document.querySelector("#probe") as Element);
  const found: Record<string, string> = {};
  for (const left of layers) {
    for (const right of layers) {
      const [i, j] = [universe.indexOf(left), universe.indexOf(right)];
      if (i >= j) continue;
      const value = style.getPropertyValue(`--pr-w${i}${j}`).trim();
      found[`${left}|${right}`] = universe[Number(value)] ?? `(none: ${value})`;
    }
  }
  return found;
}

/** The winners that a rank of the layers gives, lowest first. */
function expectedWinners(universe: readonly string[], rank: readonly string[]): Record<string, string> {
  const found: Record<string, string> = {};
  for (const left of rank) {
    for (const right of rank) {
      const [i, j] = [universe.indexOf(left), universe.indexOf(right)];
      if (i >= j) continue;
      found[`${left}|${right}`] = rank.indexOf(left) > rank.indexOf(right) ? left : right;
    }
  }
  return found;
}

async function readPage(sheets: readonly string[], classes: string, universe: readonly string[], layers: readonly string[]) {
  return inFrameAsync(sheets, `<div id="probe" class="${classes}"></div>`, (frame) => winners(frame, universe, layers));
}

const chainRank = CHAIN.slice(0, 6);

describe("the chain acme ← northwind ← contoso, contoso built with cascade.after: [\"northwind\"]", () => {
  const classes = () => ["acme", "northwind", "contoso"].map(classesOf).join(" ");

  test("ranks acme < northwind < contoso in every parse order, without an application statement", async () => {
    for (const order of permutations(["acme", "northwind", "contoso"])) {
      expect(await readPage(order.map(sheetOf), classes(), CHAIN, chainRank)).toEqual(expectedWinners(CHAIN, chainRank));
    }
  });

  test("ranks acme < northwind < contoso in every parse order, with the application's statement parsed first", async () => {
    for (const order of permutations(["acme", "northwind", "contoso"])) {
      expect(await readPage(["@layer acme, northwind, contoso;", ...order.map(sheetOf)], classes(), CHAIN, chainRank)).toEqual(
        expectedWinners(CHAIN, chainRank),
      );
    }
  });

  test("documentation: a statement that names only the imported kit puts its bases above it", async () => {
    for (const order of permutations(["acme", "northwind", "contoso"])) {
      const found = await readPage(["@layer reset, contoso, app;", ...order.map(sheetOf)], classes(), CHAIN, chainRank);
      expect(found["acme.components|contoso.components"]).toBe("acme.components");
      expect(found["northwind.components|contoso.components"]).toBe("northwind.components");
    }
  });

  test("documentation: a kit built against its base's old chain, parsed first, ranks the base above it", async () => {
    const stale = sheetOf("contoso").replaceAll("@layer acme, northwind; @layer contoso {", "@layer northwind; @layer contoso {");
    expect(stale).not.toBe(sheetOf("contoso"));
    for (const rest of permutations(["northwind", "acme"])) {
      const found = await readPage([stale, ...rest.map(sheetOf)], classes(), CHAIN, chainRank);
      expect(found["acme.components|contoso.components"]).toBe("acme.components");
    }
  });
});

describe("the chain and the diamond packed, installed from tarballs and built into a Vite application", () => {
  const appCss = (shape: string, order: readonly string[]) => cssOf(`kits-app-${shape}-${order.join("-")}`);
  const chip = () => `${classOf("kit-acme", "chipTheme")} ${classOf("kit-northwind", "chipRetheme")}`;

  test("ranks acme < northwind < contoso in every import order, with and without the application's statement", async () => {
    const classes = ["acme", "northwind", "contoso"].map(classesOf).join(" ");
    for (const order of permutations(["acme", "northwind", "contoso"])) {
      for (const prefix of [[], ["@layer acme, northwind, contoso;"]]) {
        expect(await readPage([...prefix, appCss("chain", order)], classes, CHAIN, chainRank)).toEqual(expectedWinners(CHAIN, chainRank));
      }
    }
  });

  test("ranks northwind and globex above acme in every import order, in the order the application imports them", async () => {
    const layers = ["acme.themes", "acme.components", "northwind.themes", "northwind.components", "globex.themes", "globex.components"];
    const classes = ["acme", "northwind", "globex"].map(classesOf).join(" ");
    for (const order of permutations(["acme", "northwind", "globex"])) {
      const siblings = order.filter((kit) => kit !== "acme");
      const rank = ["acme.themes", "acme.components", ...siblings.flatMap((kit) => [`${kit}.themes`, `${kit}.components`])];
      expect(await readPage([appCss("diamond", order)], classes, CHAIN, layers)).toEqual(expectedWinners(CHAIN, rank));
    }
  });

  test("a downstream's re-theme of its base's contract wins over the base's theme in every import order", async () => {
    for (const shape of ["chain", "diamond"] as const) {
      for (const order of permutations(["acme", "northwind", shape === "chain" ? "contoso" : "globex"])) {
        for (const prefix of [[], ["@layer acme, northwind;"]]) {
          await inFrameAsync([...prefix, appCss(shape, order)], `<div id="probe" class="${chip()}"></div>`, (frame) => {
            const style = frame.window.getComputedStyle(frame.document.querySelector("#probe") as Element);
            expect(style.getPropertyValue("--acme-chip-bg").trim()).toBe("rgb(2, 2, 2)");
          });
        }
      }
    }
  });

  test("a downstream's global theme on the name of its base's theme wins over it in every import order", async () => {
    for (const order of permutations(["acme", "northwind", "contoso"])) {
      await inFrameAsync([appCss("chain", order)], '<div id="probe" class="acme-dark"></div>', (frame) => {
        expect(property(frame, "#probe", "--acme-chip-bg")).toBe("rgb(4, 4, 4)");
      });
    }
  });
});

describe("two kits on one base, northwind and globex on acme", () => {
  const layers = ["acme.themes", "acme.components", "northwind.themes", "northwind.components", "globex.themes", "globex.components"];
  const classes = () => ["acme", "northwind", "globex"].map(classesOf).join(" ");

  test("rank in the order the page first loads them, both above acme", async () => {
    for (const order of permutations(["acme", "northwind", "globex"])) {
      const siblings = order.filter((kit) => kit !== "acme");
      const rank = ["acme.themes", "acme.components", ...siblings.flatMap((kit) => [`${kit}.themes`, `${kit}.components`])];
      expect(await readPage(order.map(sheetOf), classes(), CHAIN, layers)).toEqual(expectedWinners(CHAIN, rank));
    }
  });

  test("documentation: a statement with the two kits and without their base puts the base above both", async () => {
    for (const order of permutations(["acme", "northwind", "globex"])) {
      const found = await readPage(["@layer northwind, globex;", ...order.map(sheetOf)], classes(), CHAIN, layers);
      expect(found["acme.components|northwind.components"]).toBe("acme.components");
      expect(found["acme.components|globex.components"]).toBe("acme.components");
    }
  });
});

describe("the two pages of a downstream's hand-written dotted file", () => {
  const classes = () => ["acme", "northwind"].map(classesOf).join(" ");
  const layers = CHAIN.slice(0, 4);

  test("northwind.utilities opening with the chain, parsed before any module: the downstream ranks above its base", async () => {
    const file = "@layer acme, northwind.tokens, northwind.themes, northwind.components, northwind.utilities; @layer northwind.utilities { .acme-none { color: red } }";
    for (const order of permutations(["acme", "northwind"])) {
      expect(await readPage([file, ...order.map(sheetOf)], classes(), CHAIN, layers)).toEqual(expectedWinners(CHAIN, layers));
    }
  });

  test("northwind.utilities opening with its own sublayers only loses to the base: pinned", async () => {
    const file = "@layer northwind.tokens, northwind.themes, northwind.components, northwind.utilities; @layer northwind.utilities { .acme-none { color: red } }";
    for (const order of permutations(["acme", "northwind"])) {
      const found = await readPage([file, ...order.map(sheetOf)], classes(), CHAIN, layers);
      expect(found["acme.components|northwind.components"]).toBe("acme.components");
    }
  });

  test("documentation: a statement that names a role of the base, parsed first, breaks the base's role order", async () => {
    const file = "@layer acme.components, northwind.tokens, northwind.themes, northwind.components;";
    for (const order of permutations(["acme", "northwind"])) {
      const found = await readPage([file, ...order.map(sheetOf)], classes(), CHAIN, layers);
      expect(found["acme.themes|acme.components"]).toBe("acme.themes");
    }
  });

  test("documentation: a statement that puts the kit's own layer before its base, parsed first, ranks the base above it", async () => {
    const file = "@layer northwind.tokens, northwind.themes, northwind.components, acme;";
    for (const order of permutations(["acme", "northwind"])) {
      const found = await readPage([file, ...order.map(sheetOf)], classes(), CHAIN, layers);
      expect(found["acme.components|northwind.components"]).toBe("acme.components");
    }
  });

  test("documentation: a statement that lists an application layer, utilities or base, before the kit, parsed first, ranks that layer below the kit", async () => {
    for (const appLayer of ["utilities", "base"]) {
      const kitFile = `@layer ${appLayer}, northwind.tokens, northwind.themes, northwind.components; @layer northwind.components { #probe { --doc-w: northwind } }`;
      const appFile = `@layer theme, base, components, utilities; @layer ${appLayer} { #probe { --doc-w: ${appLayer} } }`;
      for (const sheets of permutations([kitFile, appFile]).filter(([first]) => first === kitFile)) {
        await inFrameAsync(sheets, `<div id="probe"></div>`, (frame) => {
          const style = frame.window.getComputedStyle(frame.document.querySelector("#probe") as Element);
          expect(style.getPropertyValue("--doc-w").trim()).toBe("northwind");
        });
      }
    }
  });
});

describe("the vendor pair, vendor.northwind built with cascade.after: [\"vendor.acme\"]", () => {
  const classes = () => ["vendor-acme", "vendor-northwind"].map(classesOf).join(" ");

  test("keeps acme's roles in order with northwind above acme in every parse order, with and without @layer vendor; first", async () => {
    for (const prefix of [[], ["@layer vendor;"]]) {
      for (const order of permutations(["vendor-acme", "vendor-northwind"])) {
        expect(await readPage([...prefix, ...order.map(sheetOf)], classes(), VENDOR, VENDOR)).toEqual(expectedWinners(VENDOR, VENDOR));
      }
    }
  });

  test("the control, the downstream built without cascade.after and parsed first, loses to acme: pinned", async () => {
    const control = `${classOf("kit-vendor-acme", "theme")} ${classOf("kit-vendor-acme", "box")} ${classesOf("vendor-northwind-plain")}`;
    const found = await readPage([sheetOf("vendor-northwind-plain"), sheetOf("vendor-acme")], control, VENDOR, VENDOR);
    expect(found["vendor.acme.components|vendor.northwind.components"]).toBe("vendor.acme.components");
  });
});

describe("the components.acme pair: a kit inside Tailwind's components layer and a kit on it", () => {
  // A Tailwind-like sheet: its statement, and a rule in each of its layers that sets the pairs.
  const tailwindSheet = () => {
    const own = ["base", "components", "utilities"];
    const blocks = own.map((layer) => {
      const index = TAILWIND.indexOf(layer);
      const declarations = TAILWIND.map((_other, k) => (k === index ? "" : `--pr-w${Math.min(index, k)}${Math.max(index, k)}: ${index};`)).join(" ");
      return `@layer ${layer} { #probe { ${declarations} } }`;
    });
    return `@layer theme, base, components, utilities; ${blocks.join(" ")}`;
  };
  const classes = () => ["components-acme", "northwind-on-components"].map(classesOf).join(" ");
  const rank = ["base", "components.acme.themes", "components.acme.components", "components", "northwind.themes", "northwind.components", "utilities"];

  test("is ordered by the application's statement parsed first, in every parse order", async () => {
    for (const order of permutations(["tailwind", "components-acme", "northwind-on-components"])) {
      const sheets = order.map((name) => (name === "tailwind" ? tailwindSheet() : sheetOf(name)));
      expect(
        await readPage(["@layer theme, base, components, northwind, utilities;", ...sheets], classes(), TAILWIND, TAILWIND),
      ).toEqual(expectedWinners(TAILWIND, rank));
    }
  });

  test("fails without the application's statement in every parse order: pinned", async () => {
    for (const order of permutations(["tailwind", "components-acme", "northwind-on-components"])) {
      const sheets = order.map((name) => (name === "tailwind" ? tailwindSheet() : sheetOf(name)));
      expect(await readPage(sheets, classes(), TAILWIND, TAILWIND)).not.toEqual(expectedWinners(TAILWIND, rank));
    }
  });
});
