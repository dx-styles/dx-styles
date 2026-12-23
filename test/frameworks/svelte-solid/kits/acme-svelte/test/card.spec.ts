import { css, varName } from "dx-styles";
import { resolveStyle, css as testCss } from "dx-styles/test-support";
import { flushSync, mount, unmount } from "svelte";
import { expect, test } from "vitest";

import Card from "../src/lib/Card.svelte";
import { cardGap } from "../src/lib/card.styles.js";

test("dx-styles is its test support", () => {
  // The alias of `vitest.config.ts`. resolveStyle() does not show it: it knows the root entry's styles too.
  expect(css).toBe(testCss);
});

test("the card has its style and sets its gap", () => {
  const component = mount(Card, {
    props: { gap: "20px", title: "Card" },
    target: document.body,
  });
  flushSync();
  const card = document.querySelector("section")!;

  expect(resolveStyle(card.className)).toMatchObject({
    display: "grid",
    padding: "16px",
  });
  expect(card.style.getPropertyValue(varName(cardGap))).toBe("20px");

  void unmount(component);
});
