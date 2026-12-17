import { expect, mock, test } from "bun:test";
import * as testSupport from "dx-styles/test-support";

// Replace the whole module before the component module loads it.
mock.module("dx-styles", () => testSupport);

const dxStyles = await import("dx-styles");
const { badge, card, cardClassName, field } = await import("./card.js");

test("replaces dx-styles with test-support for a component module", () => {
  expect(typeof dxStyles.resolveStyle).toBe("function");
  expect(testSupport.resolveStyle(card)).toEqual({ display: "grid", gap: 8 });
  expect(testSupport.resolveStyle(badge({ tone: "muted" }))).toEqual({ padding: 2, color: "gray" });
  expect(testSupport.resolveStyle(field().label)).toEqual({ fontWeight: 600 });
  expect(cardClassName("accent")).toMatch(/\S/u);
});
