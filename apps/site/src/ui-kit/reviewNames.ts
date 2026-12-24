import type { Demo, Seen } from "./demo";

interface Change extends Seen {
  readonly diff: string;
}

// The diffs are those of collectStylingManifest() for four versions of one kit.
const CHANGES = {
  rename: {
    result: "major",
    message: "A name is gone: this needs a major version, or both classes for a while.",
    diff: `-  "key": "itemIndicator",
-  "className": "acme-select__item-indicator",
+  "key": "checkMark",
+  "className": "acme-select__check-mark",
   "states": []`,
  },
  variable: {
    result: "major",
    message: "A name is gone: this needs a major version, or a fallback to the old one.",
    diff: `   {
-    "name": "--acme-accent",
+    "name": "--acme-brand",
     "contract": "acme",`,
  },
  state: {
    result: "minor",
    message: "A name is new, and none is gone: a minor version.",
    diff: `     "selector": "[data-side=\\"bottom\\"]"
+  },
+  {
+    "value": "left",
+    "selector": "[data-side=\\"left\\"]"
   }`,
  },
  private: {
    result: "none",
    message: "The file is the same. Applications can’t see this change.",
    diff: "No changes in styling-manifest.json",
  },
} satisfies Record<string, Change>;

const changeOf = (name: unknown): Change => CHANGES[name as keyof typeof CHANGES];

export const reviewNames: Demo = {
  legend: "What the change does",
  controls: [
    { name: "change", value: "rename", label: "renames a part", checked: true },
    { name: "change", value: "variable", label: "renames a variable" },
    { name: "change", value: "state", label: "adds a value to a state" },
    { name: "change", value: "private", label: "rewrites a private element" },
  ],
  sheets: ({ change }) => [{ code: changeOf(change).diff, diff: true }],
  look: (_root, { change }) => {
    const { result, message } = changeOf(change);
    return { result, message };
  },
};
