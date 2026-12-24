import { afterEach, describe, expect, test } from "vitest";

import { choiceOf, pageHtml, type Choice } from "../../apps/site/src/ui-kit/demo";
import { demos } from "../../apps/site/src/ui-kit/demos";

// The guides under "Style a UI kit" say what a browser does with a page. Their live examples read
// the answer from the page itself, and here is every answer that the guides rely on.
const EXPECTED: Record<string, readonly (readonly [Choice, string])[]> = {
  "public-names": [
    [{ by: "tree", next: false }, "found"],
    [{ by: "tree", next: true }, "lost"],
    [{ by: "generated", next: false }, "found"],
    [{ by: "generated", next: true }, "lost"],
    [{ by: "public", next: false }, "found"],
    [{ by: "public", next: true }, "found"],
  ],
  "one-layer": [
    [{ short: false, last: false, layer: false }, "white"],
    [{ short: false, last: true, layer: false }, "white"],
    [{ short: true, last: false, layer: false }, "black"],
    [{ short: true, last: true, layer: false }, "white"],
    [{ short: false, last: false, layer: true }, "black"],
    [{ short: false, last: true, layer: true }, "black"],
    [{ short: true, last: false, layer: true }, "black"],
    [{ short: true, last: true, layer: true }, "black"],
  ],
  states: [
    [{ form: "raw", open: false }, "wrong"],
    [{ form: "raw", open: true }, "right"],
    [{ form: "presence", open: false }, "right"],
    [{ form: "presence", open: true }, "right"],
    [{ form: "value", open: false }, "right"],
    [{ form: "value", open: true }, "right"],
  ],
  variables: [
    [{ sets: "none" }, "3 colors"],
    [{ sets: "property" }, "one color"],
    [{ sets: "variable" }, "3 colors"],
  ],
  defaults: [
    [{ theme: false, fallback: false }, "transparent"],
    [{ theme: true, fallback: false }, "theme"],
    [{ theme: false, fallback: true }, "default"],
    [{ theme: true, fallback: true }, "theme"],
  ],
  themes: [
    [{ text: false, popup: false }, "unreadable card, light popup"],
    [{ text: true, popup: false }, "readable card, light popup"],
    [{ text: false, popup: true }, "unreadable card, dark popup"],
    [{ text: true, popup: true }, "readable card, dark popup"],
  ],
  "exported-names": [
    [{ names: "text", update: false }, "found"],
    [{ names: "text", update: true }, "lost"],
    [{ names: "import", update: false }, "found"],
    [{ names: "import", update: true }, "stopped"],
  ],
};

describe("the live examples of the guides", () => {
  afterEach(() => {
    document.body.replaceChildren();
  });

  test("every example with a page is checked here", () => {
    const withPage = Object.entries(demos).flatMap(([name, demo]) => (demo?.page ? [name] : []));
    expect(Object.keys(EXPECTED).sort()).toEqual(withPage.sort());
  });

  for (const [name, cases] of Object.entries(EXPECTED)) {
    const demo = demos[name]!;

    test(`${name}: the first choice is one of the cases`, () => {
      expect(cases.map(([choice]) => choice)).toContainEqual(choiceOf(demo.controls));
    });

    test.each(cases)(`${name}: %o is %s`, (choice, result) => {
      const root = document.body
        .appendChild(document.createElement("div"))
        .attachShadow({ mode: "open" });
      root.innerHTML = pageHtml(demo, choice)!;
      const seen = demo.look(root, choice);
      expect(seen.result).toBe(result);
      if (name === "one-layer") {
        // The sentence is made from the controls, and the winner comes from the browser.
        expect(seen.message.toLowerCase()).toContain(result);
        expect(demo.sheets(choice)[seen.loser!].contested).not.toContain(result);
      }
    });
  }
});
