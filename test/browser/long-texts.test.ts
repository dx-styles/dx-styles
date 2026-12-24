import { createTheme, createTokenContract, css, recipe } from "dx-styles";
import { expect, test } from "vitest";

// Without the plugin, the calls read the texts of a style and of a theme in the engine of the
// page. Some versions of JavaScriptCore end an expression with a repeated group early and report
// no match, so that a check with one refused each string of more than about 40 characters.
const address = 'url("https://acme.example/images/products/hero-background-large-dark.png")';

test("css(), recipe() and createTheme() take a long address in quotes", () => {
  expect(address.length).toBeGreaterThan(60);

  expect(css({ backgroundImage: address })).toMatch(/^dxs_\w+$/u);
  expect(css({ [`@supports (background: ${address})`]: { color: "red" } })).toMatch(/^dxs_\w+$/u);
  expect(recipe({ base: { backgroundImage: address } })()).toMatch(/^dxs_\w+$/u);

  const tokens = createTokenContract({ hero: { $default: address } }, { prefix: "acme" });
  expect(tokens.hero).toBe(`var(--acme-hero, ${address})`);
  expect(createTheme(tokens, { hero: address }, { name: "acme-dark" })).toBe("acme-dark");
  expect(createTheme(tokens, {}, { name: "acme-light", extra: { backgroundImage: address } })).toBe(
    "acme-light",
  );
});
