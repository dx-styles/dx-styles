import * as dxStyles from "dx-styles";
import { resolveStyle } from "dx-styles/test-support";
import { expect, test, vi } from "vitest";

import { badge, card, cardClassName, field } from "./card.js";

vi.mock("dx-styles", () => import("dx-styles/test-support"));

test("replaces dx-styles with test-support for a component module", () => {
  expect(typeof dxStyles.resolveStyle).toBe("function");
  expect(resolveStyle(card)).toEqual({ display: "grid", gap: 8 });
  expect(resolveStyle(badge({ tone: "muted" }))).toEqual({ padding: 2, color: "gray" });
  expect(resolveStyle(field().label)).toEqual({ fontWeight: 600 });
  expect(cardClassName("accent")).toMatch(/\S/u);
});
