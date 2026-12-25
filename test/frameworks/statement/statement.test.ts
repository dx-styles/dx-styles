// Where an application puts its layer statement, host by host: in its place it ranks the layers on every
// page. What a wrong place does is in host-mistakes.test.ts, which `bun run test:frameworks` leaves out.
import { describe, expect, test } from "vitest";

import { warnedCalls } from "../shared/pages.ts";
import { expectEverywhere, openPage, setUp, start } from "./applications.ts";
import {
  hosts,
  independentKits,
  modes,
  rows,
  STATEMENT,
  TAILWIND,
} from "./hosts.ts";

setUp("statement");

for (const host of rows)
  describe(host.title, () => {
    for (const mode of modes)
      test(`${mode}: the statement in its place ranks the layers on every page`, async () => {
        await expectEverywhere(host, mode, STATEMENT);
      });

    if (host.tailwind)
      for (const mode of modes)
        test(`${mode}: the statement above \`@import "tailwindcss"\` ranks Tailwind's utilities above the kits`, async () => {
          await expectEverywhere(host, mode, TAILWIND, {
            stylesheet: "tailwind",
          });
        });
  });

describe("a plain Vite application with two kits that do not know each other", () => {
  const host = {
    ...hosts.vite,
    kits: independentKits,
    title: "Vite with independent kits",
  };
  // The kit that the statement names last has its CSS first.
  const kit = "northwind";

  for (const mode of modes) {
    test(`${mode}: the statement ranks them`, async () => {
      await expectEverywhere(host, mode, STATEMENT, { kit });
    });
    test(`${mode}: the statement above \`@import "tailwindcss"\` ranks them below Tailwind's utilities`, async () => {
      await expectEverywhere(host, mode, TAILWIND, {
        kit,
        stylesheet: "tailwind",
      });
    });
  }
});

test("a plain Vite application without the build plugin, dev: a call of dx-styles warns in the console, once for each function", async () => {
  const calls = `import { css, keyframes } from "dx-styles";

for (const color of ["red", "blue"]) {
  css({ color });
  keyframes({ to: { color } });
}
`;
  const { url } = await start(hosts.vite, "dev", {
    edits: [["src/probe.js", (text) => calls + text]],
  });
  await openPage(`${url}eager`, true, async (page, printed) => {
    // The server reloads the first page when it finds a dependency late.
    printed.length = 0;
    await page.reload({ waitUntil: "networkidle" });
    const output = printed.join("\n");
    expect(warnedCalls(output)).toEqual(["css", "keyframes"]);
    expect(output).toMatch(/Called at .+\/src\/probe\.js:4:3\b/u);
  });
});

describe("Next.js App Router", () => {
  test.each([hosts.nextWebpack, hosts.nextTurbopack])(
    "$title, build: with `experimental.inlineCss` the first stylesheet is a `style` element, and the statement stays first",
    async (host) => {
      const url = await expectEverywhere(host, "build", STATEMENT, {
        env: { EXPERIMENTAL: `{ "inlineCss": true }` },
      });
      const first = await openPage(`${url}eager`, false, (page) =>
        page
          .locator('link[rel~="stylesheet"], style')
          .first()
          .evaluate((element) => element.localName),
      );
      expect(first).toBe("style");
    },
  );
});
