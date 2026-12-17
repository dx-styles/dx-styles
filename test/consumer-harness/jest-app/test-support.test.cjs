const dxStyles = require("dx-styles");
const { resolveStyle } = require("dx-styles/test-support");

const { badge, card, cardClassName, field } = require("./card.js");

test("replaces dx-styles with test-support for a component module", () => {
  expect(typeof dxStyles.resolveStyle).toBe("function");
  expect(resolveStyle(card)).toEqual({ display: "grid", gap: 8 });
  expect(resolveStyle(badge({ tone: "muted" }))).toEqual({ padding: 2, color: "gray" });
  expect(resolveStyle(field().label)).toEqual({ fontWeight: 600 });
  expect(cardClassName("accent")).toMatch(/\S/u);
});
