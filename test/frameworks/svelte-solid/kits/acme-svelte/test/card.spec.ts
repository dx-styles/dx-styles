import { varName } from "dx-styles";
import { resolveStyle } from "dx-styles/test-support";
import { flushSync, mount, unmount } from "svelte";
import { expect, test } from "vitest";

import Card from "../src/lib/Card.svelte";
import { cardGap } from "../src/lib/card.styles.js";

// `vitest.config.ts` maps `dx-styles` to its test support, so the style modules need no build.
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
