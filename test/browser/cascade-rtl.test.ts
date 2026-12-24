import { describe, expect, test } from "vitest";

import { classOf, cssOf, element, inFrameAsync, property } from "./cascade-frame";
import type { Frame } from "./render";

// `$rtl` in the CSS of a default Vite 8 production build. `rtl-mirror.test.ts` compares whole
// styles between the two directions; here is where the direction comes from, and what stands
// beside a `$rtl` side. Every case runs in every engine of the runner.
const HEBREW = "אבג";

const paddings = (frame: Frame, selector: string, pseudo?: string) =>
  ["padding-left", "padding-right"].map((name) => property(frame, selector, name, pseudo));
const margins = (frame: Frame, selector: string) =>
  ["margin-left", "margin-right"].map((name) => property(frame, selector, name));

describe("$rtl in a default Vite 8 production build", () => {
  const cls = (binding: string) => classOf("rtl", binding);
  const start = () => `<div id="e" class="${cls("start")}">a</div>`;
  const read = <T>(body: string, get: (frame: Frame) => T, html = "") => inFrameAsync([cssOf("rtl")], body, get, { html });

  test("follows the direction of the element, not the language", async () => {
    const own = (frame: Frame) => paddings(frame, "#e");
    expect(await read(start(), own, ' lang="en" dir="rtl"')).toEqual(["0px", "4px"]);
    expect(await read(start(), own, ' lang="ar" dir="ltr"')).toEqual(["4px", "0px"]);
    expect(await read(`<div dir="ltr">${start()}</div>`, own, ' dir="rtl"')).toEqual(["4px", "0px"]);
    expect(await read(start().replace("<div", '<div dir="rtl"'), own)).toEqual(["0px", "4px"]);
  });

  test("follows the direction property, set by a class or on the element", async () => {
    expect(await read(`<style>.acme-rtl{direction:rtl}</style><div class="acme-rtl">${start()}</div>`, (frame) => paddings(frame, "#e"))).toEqual(["0px", "4px"]);
  });

  test("dir=auto on the element follows its text", async () => {
    const body = [HEBREW, "abc"].map((text, n) => `<div id="e${n}" dir="auto" class="${cls("start")}">${text}</div>`).join("");
    expect(await read(body, (frame) => ["#e0", "#e1"].map((id) => paddings(frame, id)))).toEqual([["0px", "4px"], ["4px", "0px"]]);
  });

  test("an element of a shadow tree takes the direction of the host", async () => {
    await inFrameAsync([], `<div id="host" dir="rtl"></div>`, (frame) => {
      const shadow = element(frame, "#host").attachShadow({ mode: "open" });
      shadow.innerHTML = `<style>${cssOf("rtl")}</style><div class="${cls("start")}">a</div>`;
      const { paddingLeft, paddingRight } = frame.window.getComputedStyle(shadow.querySelector("div") as Element);
      expect([paddingLeft, paddingRight]).toEqual(["0px", "4px"]);
    });
  });

  test("a ::before and a selector list with pseudo-elements mirror", async () => {
    await read(`<div id="b" class="${cls("before")}">a</div><div id="list" class="${cls("list")}">b</div>`, (frame) => {
      expect(property(frame, "#b", "right", "::before")).toBe("3px");
      expect(property(frame, "#b", "left", "::before")).not.toBe("3px");
      for (const pseudo of ["::before", "::after"]) {
        expect(paddings(frame, "#list", pseudo)).toEqual(["0px", "2px"]);
      }
    }, ' dir="rtl"');
  });

  test("the selectors of a :global() block mirror, with $rtl set there and inherited", async () => {
    const body = `<i id="chip" class="acme-chip">a</i><i id="tag" class="acme-tag">b</i>`;
    const both = (frame: Frame) => ["#chip", "#tag"].map((id) => paddings(frame, id));
    expect(await read(body, both)).toEqual([["8px", "0px"], ["9px", "0px"]]);
    expect(await read(body, both, ' dir="rtl"')).toEqual([["0px", "8px"], ["0px", "9px"]]);
  });

  test("a child with a direction of its own aligns to its own start", async () => {
    const body = `<div class="${cls("start")}"><p id="ltr" dir="ltr"><i>a</i></p><p id="rtl"><i>a</i></p></div>`;
    await read(body, (frame) => {
      const gap = (id: string) => element(frame, `${id} i`).getBoundingClientRect().left - element(frame, id).getBoundingClientRect().left;
      expect(gap("#ltr")).toBe(0);
      expect(gap("#rtl")).toBeGreaterThan(100);
    }, ' dir="rtl"');
  });

  // Limits that the guide names.
  test.each([
    { first: "plain", second: "over", ltr: ["8px", "0px"], rtl: ["2px", "8px"] },
    { first: "start", second: "plain", ltr: ["2px", "0px"], rtl: ["2px", "4px"] },
  ])("docs: right-to-left has both sides of $first and $second, where one has no marker", async ({ first, second, ltr, rtl }) => {
    const body = `<div id="e" class="${cls(first)} ${cls(second)}">a</div>`;
    expect(await read(body, (frame) => paddings(frame, "#e"))).toEqual(ltr);
    expect(await read(body, (frame) => paddings(frame, "#e"), ' dir="rtl"')).toEqual(rtl);
  });

  test("docs: in vertical writing set by an ancestor the side is the top", async () => {
    expect(await read(`<div style="writing-mode:vertical-rl">${start()}</div>`, (frame) => [property(frame, "#e", "padding-top"), ...paddings(frame, "#e")])).toEqual(["4px", "0px", "0px"]);
  });
});

describe("keys for right-to-left beside $rtl, in a build that keeps :dir()", () => {
  const cls = (binding: string) => classOf("rtl-authored", binding);
  const body = () =>
    `<div id="element" class="${cls("element")}"></div><div id="ancestor" class="${cls("ancestor")}"></div><div id="before" class="${cls("before")}"></div>
<div class="acme-dark"><div id="dark" class="${cls("dark")}"></div><div id="wide" class="${cls("wide")}"></div><div id="kept" class="${cls("kept")}"></div></div><div id="block" class="acme-chip"></div>`;
  const read = (html: string) =>
    inFrameAsync([cssOf("rtl-authored")], body(), (frame) => ({
      ...Object.fromEntries(["element", "ancestor", "block", "dark", "wide", "kept"].map((id) => [id, margins(frame, `#${id}`)])),
      before: ["left", "right"].map((name) => property(frame, "#before", name, "::before")),
    }), { html, width: 800 });

  test("do nothing in left-to-right", async () => {
    const same = ["5px", "0px"];
    expect(await read("")).toEqual({ ancestor: same, before: ["3px", "auto"], block: same, dark: same, element: same, kept: same, wide: same });
  });

  test("keep the sides that the author wrote in right-to-left", async () => {
    const right = ["0px", "7px"];
    expect(await read(' dir="rtl"')).toEqual({ ancestor: right, before: ["auto", "7px"], block: right, dark: right, element: ["7px", "0px"], kept: right, wide: right });
  });
});
