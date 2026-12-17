import { expect, test } from "vitest";

import { inFrame } from "./render";

const red = "rgb(255, 0, 0)";
const blue = "rgb(0, 0, 255)";

// The defaults sit on `:root, :host`, the theme class sets the token, a component reads it. The
// document and every shadow root carry the same stylesheet.
const themeSheet = `@layer acme.tokens, acme.themes, acme.components;
@layer acme.tokens { :root, :host { --tok: rgb(255, 0, 0); } }
@layer acme.themes { .acme-mode-dark { --tok: rgb(0, 0, 255); } }
@layer acme.components { .comp { color: var(--tok); } }`;

const body = `<div class="acme-mode-dark">
  <div class="comp" id="light-comp">light DOM</div>
  <div id="host"></div>
  <div id="themed-host" class="acme-mode-dark"></div>
</div>`;

test("a theme class reaches the light DOM, stops at a shadow root's :host defaults, and applies on the host", () => {
  const colors = inFrame([themeSheet], body, (frame) => {
    const shadowColor = (hostId: string) => {
      const host = frame.document.getElementById(hostId);
      if (!host) {
        throw new Error(`No element #${hostId}`);
      }
      const root = host.attachShadow({ mode: "open" });
      const sheet = new frame.window.CSSStyleSheet();
      sheet.replaceSync(themeSheet);
      root.adoptedStyleSheets = [sheet];
      root.innerHTML = '<div class="comp">shadow</div>';
      const component = root.querySelector(".comp");
      if (!component) {
        throw new Error("No component in the shadow root");
      }
      return frame.window.getComputedStyle(component).color;
    };
    const lightComponent = frame.document.getElementById("light-comp");
    if (!lightComponent) {
      throw new Error("No element #light-comp");
    }
    return {
      lightDom: frame.window.getComputedStyle(lightComponent).color,
      shadowUnderThemedAncestor: shadowColor("host"),
      shadowOfThemedHost: shadowColor("themed-host"),
    };
  });

  expect(colors).toEqual({
    lightDom: blue,
    shadowUnderThemedAncestor: red,
    shadowOfThemedHost: blue,
  });
});
