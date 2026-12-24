import { rm } from "node:fs/promises";
import { join } from "node:path";

import { chromium, firefox, webkit, type Browser } from "playwright";
import { afterAll, beforeAll, describe, expect, inject, test } from "vitest";

import type { KitSpec } from "../kits.ts";
import { buildHost, firstStatement, freePort, readHostPage, runIn, startServer } from "./hosts.ts";

const engines = { chromium, firefox, webkit } as const;

// The base ships a hand-written layer, acme-final, after its built CSS; northwind is built on it.
const FINAL_UNIVERSE = ["acme.themes", "acme.components", "acme-final", "northwind.themes", "northwind.components"];
const finalKits: readonly KitSpec[] = [
  { final: "acme-final", layer: "acme", name: "acme", universe: FINAL_UNIVERSE },
  { after: ["acme"], bases: ["acme"], layer: "northwind", name: "northwind", universe: FINAL_UNIVERSE },
];

const page = (kits: readonly string[]) => `<script>
${kits.map((kit) => `  import { box as ${kit}Box, theme as ${kit}Theme } from "${kit}";`).join("\n")}
</script>

<div id="probe" class={[acmeTheme, acmeBox, "acme-final", northwindTheme, northwindBox].join(" ")}>probe</div>
`;

const STATEMENT_HTML = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <style>@layer acme, northwind, acme-final;</style>
    %sveltekit.head%
  </head>
  <body>
    <div>%sveltekit.body%</div>
  </body>
</html>
`;

/** The pair of acme-final and northwind's components, as `pairWinnersScript` keys it. */
const FINAL_PAIR = `${FINAL_UNIVERSE.indexOf("acme-final")}-${FINAL_UNIVERSE.indexOf("northwind.components")}`;

for (const { route, kits, statement, top, winner } of [
  { kits: ["acme", "northwind"], route: "base-first", statement: false, top: ["acme", "acme-final", "northwind"], winner: "northwind.components" },
  { kits: ["acme", "northwind"], route: "base-first", statement: true, top: ["acme", "northwind", "acme-final"], winner: "acme-final" },
  { kits: ["northwind", "acme"], route: "dependent-first", statement: false, top: ["acme", "northwind", "acme-final"], winner: "acme-final" },
]) {
  const title = `docs: SvelteKit production build of the ${route.replace("-", " ")} route, a base with a trailing layer, ${statement ? "with" : "without"} the application's statement`;
  describe(title, () => {
    let browser: Browser;
    let server: { url: string; stop(): Promise<void> };

    beforeAll(async () => {
      browser = await engines[inject("hostEngine")].launch();
      const files: Record<string, string> = { [`src/routes/${route}/+page.svelte`]: page(kits) };
      if (statement) files["src/app.html"] = STATEMENT_HTML;
      const build = async (copy: string) => {
        await rm(join(copy, "src/routes", route === "base-first" ? "dependent-first" : "base-first"), { force: true, recursive: true });
        runIn(copy, "vite", ["build"]);
      };
      const dir = await buildHost(`sveltekit-final-${route}${statement ? "-statement" : ""}`, build, files, finalKits, "sveltekit");
      const port = await freePort();
      server = await startServer(dir, "vite", ["preview", "--host", "127.0.0.1", "--port", String(port), "--strictPort"], port);
    });

    afterAll(async () => {
      await server?.stop();
      await browser?.close();
    });

    test(`declares ${top.join(", ")} and ${winner} wins over the other of acme-final and northwind`, async () => {
      const tab = await browser.newPage();
      try {
        await tab.goto(new URL(route, server.url).href);
        const read = await readHostPage(tab, FINAL_UNIVERSE.length, title);
        // The top-level layers in the order the page first declares them, a sublayer naming its own.
        expect([...new Set(read.declared.map((name) => name.split(".")[0]))]).toEqual(top);
        if (statement) expect(firstStatement(read)).toEqual(["acme", "northwind", "acme-final"]);
        expect(read.winners[FINAL_PAIR]).toBe(String(FINAL_UNIVERSE.indexOf(winner)));
      } finally {
        await tab.close();
      }
    });
  });
}
