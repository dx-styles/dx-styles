import { expect, mock, test } from "bun:test";
import { writeFileSync } from "node:fs";
import { join } from "node:path";

import * as testSupport from "dx-styles/test-support";

// Replace the whole module before the component module loads it.
mock.module("dx-styles", () => testSupport);

const dxStyles = await import("dx-styles");
const { badge, card, cardClassName, field } = await import("./card.js");
const { card: contractCard, references, tokens } = await import("./contracts.js");
const { messages } = await import("./contract-errors.js");

test("replaces dx-styles with test-support for a component module", () => {
  expect(typeof dxStyles.resolveStyle).toBe("function");
  expect(testSupport.resolveStyle(card)).toEqual({ display: "grid", gap: 8 });
  expect(testSupport.resolveStyle(badge({ tone: "muted" }))).toEqual({ padding: 2, color: "gray" });
  expect(testSupport.resolveStyle(field().label)).toEqual({ fontWeight: 600 });
  expect(cardClassName("brand")).toMatch(/\S/u);
});

test("gives the values and the errors of contracts without the plugin", () => {
  // The harness compares them with the values of the application's build.
  writeFileSync(join(import.meta.dir, "contracts.json"), JSON.stringify({ card: contractCard, messages, references, tokens }));
  expect(messages).not.toContain("no error");
});
