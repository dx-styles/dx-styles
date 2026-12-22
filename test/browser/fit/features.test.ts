import { expect, test } from "vitest";

import { inFrame, computed } from "../render";
import { requireFeatures, supportedForms } from "./cases";

// A case that stands behind a feature the engine lacks counts as not run in that engine: the test
// records the feature and the engine in `meta.skipped`, and either skips or drops that one form.

test("a case behind an unknown property is skipped and records why", async (context) => {
  await requireFeatures(context, ["acme-unknown: 1"]);
  expect.unreachable("an engine supports acme-unknown");
});

test("a case behind a known property runs", async (context) => {
  await requireFeatures(context, ["color: red"]);
  expect(
    inFrame([".x { color: red }"], '<p class="x">x</p>', (frame) =>
      computed(frame, ".x", "color"),
    ),
  ).toBe("rgb(255, 0, 0)");
});

test("a form behind an unknown property leaves the case and the other form is still read", async (context) => {
  const forms = await supportedForms(context, [
    { css: ".x { color: red }", value: "rgb(255, 0, 0)" },
    {
      css: ".x { acme-unknown: 1; color: blue }",
      value: "rgb(0, 0, 255)",
      checks: ["acme-unknown: 1"],
    },
  ]);
  expect(forms).toHaveLength(1);
  for (const form of forms) {
    expect(
      inFrame([form.css], '<p class="x">x</p>', (frame) =>
        computed(frame, ".x", "color"),
      ),
    ).toBe(form.value);
  }
});
