import { select, selectStyles } from "acme";
import { afterEach, expect, test } from "vitest";

import "./layers.css";
import "./app.css";
import "acme/theme";

// `layers.css` and `app.css` are those of `docs/using-a-library.md`.

afterEach(() => {
  document.documentElement.className = "";
});

const read = (element, ...names) => {
  const style = getComputedStyle(element);
  return names.map((name) => style.getPropertyValue(name));
};

test("the application's rules win over the library, and the library over the reset", () => {
  document.body.innerHTML = `
    <div id="plain" class="${selectStyles().popup}"></div>
    <div id="small" class="${selectStyles().popup}" data-size="sm" data-state="open"></div>
    <div id="reset"></div>
  `;
  const popup = document.querySelector("#plain");
  const small = document.querySelector("#small");

  expect(selectStyles().popup).toContain(select.popup.className);
  expect(
    read(popup, "display", "position", "padding-top", "outline-style"),
  ).toEqual(["grid", "absolute", "8px", "none"]);
  expect(read(small, "padding-top", "outline-style")).toEqual(["4px", "solid"]);
  expect(read(document.querySelector("#reset"), "padding-top")).toEqual([
    "1px",
  ]);
});

test("a value for the light theme leaves the dark one alone", () => {
  const root = document.documentElement;
  expect(read(root, "--acme-color-brand", "--acme-color-surface")).toEqual([
    "rebeccapurple",
    "white",
  ]);
  root.className = "acme-dark";
  expect(read(root, "--acme-color-brand", "--acme-color-surface")).toEqual([
    "navy",
    "black",
  ]);
});
