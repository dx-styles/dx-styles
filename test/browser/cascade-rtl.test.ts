import { describe, expect, test } from "vitest";

import { classOf, cssOf, element, inFrameAsync, property } from "./cascade-frame";
import type { Frame } from "./render";

// `$rtl` on this checkout's output, whose override sits in the element's own compound, on the CSS of
// a Vite 8 library build that keeps `:dir()` and on the CSS of a default production build, which
// rewrites `:dir(rtl)` into `:is(:lang(…))`. Each case runs on both builds: on the rewritten one an
// rtl context carries a right-to-left language, and a twin without it shows that the direction
// alone does not match there. Every case runs in every engine of the runner.
const HEBREW = "אבג";

const mirrored = (frame: Frame, selector: string) =>
  property(frame, selector, "padding-right") === "4px" && property(frame, selector, "padding-left") === "0px";

for (const [fixture, rewritten] of [
  ["rtl-kept", false],
  ["rtl-default", true],
] as const) {
  describe(`$rtl on ${rewritten ? "a default Vite 8 production build, which rewrites :dir(rtl) into :is(:lang(…))" : "a build that keeps :dir()"}`, () => {
    const css = () => cssOf(fixture);
    const cls = (binding: string) => classOf(fixture, binding);
    // The attributes of an rtl and an ltr context; the rewritten build matches the language only.
    const rtl = rewritten ? ' dir="rtl" lang="ar"' : ' dir="rtl"';
    const ltr = rewritten ? ' dir="ltr" lang="en"' : ' dir="ltr"';

    test("an ltr island inside an rtl page keeps the authored sides", async () => {
      await inFrameAsync([css()], `<div${ltr}><div id="e" class="${cls("start")}">a</div></div>`, (frame) => {
        expect(mirrored(frame, "#e")).toBe(false);
        expect(property(frame, "#e", "padding-left")).toBe("4px");
      }, { html: rtl });
    });

    test("an element with its own dir and the root with its own dir mirror", async () => {
      await inFrameAsync([css()], `<div id="e"${rtl} class="${cls("start")}">a</div>`, (frame) => {
        expect(mirrored(frame, "#e")).toBe(true);
      });
      await inFrameAsync([css()], `<div id="e" class="${cls("start")}">a</div>`, (frame) => {
        expect(mirrored(frame, "#e")).toBe(true);
      }, { html: rtl });
    });

    test("dir=auto on the element follows its text", async () => {
      const hebrew = rewritten ? ' lang="he"' : "";
      await inFrameAsync([css()], `<div id="e" dir="auto"${hebrew} class="${cls("start")}">${HEBREW}</div><div id="l" dir="auto" class="${cls("start")}">abc</div>`, (frame) => {
        expect(mirrored(frame, "#e")).toBe(true);
        expect(mirrored(frame, "#l")).toBe(false);
      });
    });

    test("the top element of a shadow tree and an element below it mirror", async () => {
      // The host carries the direction. The rewritten build matches the language only, so there the
      // top element of the shadow tree carries `lang`, and the element below it inherits it inside
      // the tree. Not covered: a language on the host or on <html>. HTML gives it to the top element
      // of the tree, but Firefox 162 does not match :lang() there.
      const language = rewritten ? ' lang="ar"' : "";
      await inFrameAsync([], `<div id="host" dir="rtl"></div>`, (frame) => {
        const shadow = element(frame, "#host").attachShadow({ mode: "open" });
        shadow.innerHTML = `<style>${css()}</style><div id="top"${language} class="${cls("start")}"><div id="below" class="${cls("start")}">a</div></div>`;
        for (const id of ["#top", "#below"]) {
          const style = frame.window.getComputedStyle(shadow.querySelector(id) as Element);
          expect([style.paddingLeft, style.paddingRight]).toEqual(["0px", "4px"]);
        }
      });
    });

    test("a ::before and a selector list with pseudo-elements mirror", async () => {
      await inFrameAsync([css()], `<div${rtl}><div id="b" class="${cls("before")}">a</div><div id="list" class="${cls("list")}">b</div></div>`, (frame) => {
        expect(property(frame, "#b", "right", "::before")).toBe("3px");
        expect(property(frame, "#b", "left", "::before")).not.toBe("3px");
        for (const pseudo of ["::before", "::after"]) {
          expect(property(frame, "#list", "padding-right", pseudo)).toBe("2px");
          expect(property(frame, "#list", "padding-left", pseudo)).toBe("0px");
        }
      });
    });

    test("an authored :dir(rtl) & comes after the generated override and wins on a mirrored property", async () => {
      await inFrameAsync([css()], `<div${rtl}><div id="e" class="${cls("authored")}">a</div></div>`, (frame) => {
        expect(property(frame, "#e", "padding-top")).toBe("6px");
        expect(property(frame, "#e", "margin-right")).toBe("7px");
        expect(property(frame, "#e", "margin-left")).toBe("0px");
      });
    });

    test("the direction property is a non-match", async () => {
      await inFrameAsync([css()], `<div style="direction:rtl"><div id="e" class="${cls("start")}">a</div></div>`, (frame) => {
        expect(mirrored(frame, "#e")).toBe(false);
      });
    });

    test("a $rtl rule in a :global() block, set there and inherited, mirrors only in rtl", async () => {
      for (const [attributes, expected] of [
        [ltr, ["8px", "0px", "9px", "0px"]],
        [rtl, ["0px", "8px", "0px", "9px"]],
      ] as const) {
        await inFrameAsync(
          [css()],
          `<div${attributes}><span id="chip" class="acme-chip">a</span><span id="tag" class="acme-tag">b</span></div>`,
          (frame) => {
            expect([
              property(frame, "#chip", "padding-left"),
              property(frame, "#chip", "padding-right"),
              property(frame, "#tag", "padding-left"),
              property(frame, "#tag", "padding-right"),
            ]).toEqual(expected);
          },
        );
      }
    });

    test(rewritten ? "follows the language, not the direction: pinned as the rewrite" : "follows the direction, not the language", async () => {
      await inFrameAsync([css()], `<div dir="rtl"><div id="dir" class="${cls("start")}">a</div></div><div dir="ltr" lang="ar"><div id="lang" class="${cls("start")}">b</div></div>`, (frame) => {
        expect(mirrored(frame, "#dir")).toBe(!rewritten);
        expect(mirrored(frame, "#lang")).toBe(rewritten);
      });
      await inFrameAsync([css()], `<div id="e" class="${cls("start")}">a</div>`, (frame) => {
        expect(mirrored(frame, "#e")).toBe(!rewritten);
      }, { html: ' lang="en" dir="rtl"' });
    });
  });
}
