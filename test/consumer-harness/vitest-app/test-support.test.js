import { writeFileSync } from "node:fs";
import { join } from "node:path";

import * as dxStyles from "dx-styles";
import { resolveStyle } from "dx-styles/test-support";
import { expect, test, vi } from "vitest";

import { badge, card, cardClassName, field } from "./card.js";
import { messages } from "./contract-errors.js";
import { card as contractCard, references, tokens } from "./contracts.js";

vi.mock("dx-styles", () => import("dx-styles/test-support"));

test("replaces dx-styles with test-support for a component module", () => {
  expect(typeof dxStyles.resolveStyle).toBe("function");
  expect(resolveStyle(card)).toEqual({ display: "grid", gap: 8 });
  expect(resolveStyle(badge({ tone: "muted" }))).toEqual({ padding: 2, color: "gray" });
  expect(resolveStyle(field().label)).toEqual({ fontWeight: 600 });
  expect(cardClassName("brand")).toMatch(/\S/u);
});

test("gives the values and the errors of contracts without the plugin", () => {
  // The harness compares them with the values of the application's build.
  writeFileSync(join(import.meta.dirname, "contracts.json"), JSON.stringify({ card: contractCard, messages, references, tokens }));
  expect(messages).not.toContain("no error");
});
