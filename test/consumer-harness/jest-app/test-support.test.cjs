const { writeFileSync } = require("node:fs");
const { join } = require("node:path");

const dxStyles = require("dx-styles");
const { resolveStyle } = require("dx-styles/test-support");

const { badge, card, cardClassName, field } = require("./card.js");
const { messages } = require("./contract-errors.js");
const { card: contractCard, references, tokens } = require("./contracts.js");

test("replaces dx-styles with test-support for a component module", () => {
  expect(typeof dxStyles.resolveStyle).toBe("function");
  expect(resolveStyle(card)).toEqual({ display: "grid", gap: 8 });
  expect(resolveStyle(badge({ tone: "muted" }))).toEqual({ padding: 2, color: "gray" });
  expect(resolveStyle(field().label)).toEqual({ fontWeight: 600 });
  expect(cardClassName("brand")).toMatch(/\S/u);
});

test("gives the values and the errors of contracts without the plugin", () => {
  // The harness compares them with the values of the application's build.
  writeFileSync(join(__dirname, "contracts.json"), JSON.stringify({ card: contractCard, messages, references, tokens }));
  expect(messages).not.toContain("no error");
});
