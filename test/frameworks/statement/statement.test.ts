// Where an application puts its layer statement, host by host: in its place it ranks the layers on every
// page. What a wrong place does is in host-mistakes.test.ts, which `bun run test:frameworks` leaves out.
import { describe, expect, test } from "vitest";

import { expectEverywhere, openPage, setUp } from "./applications.ts";
import { hosts, modes, rows, STATEMENT, TAILWIND } from "./hosts.ts";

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
