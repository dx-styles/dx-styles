import { afterEach, expect, test } from "vitest";

import { marker } from "../fixtures/browser/marker.styles";

afterEach(() => {
  document.body.replaceChildren();
});

test("a css() style built by the WyW Vite plugin applies its declarations", () => {
  const element = document.createElement("div");
  element.className = marker;
  document.body.appendChild(element);

  const style = getComputedStyle(element);
  expect({ color: style.color, paddingTop: style.paddingTop }).toEqual({
    color: "rgb(0, 128, 0)",
    paddingTop: "3px",
  });
});
