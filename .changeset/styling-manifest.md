---
"dx-styles": minor
---

Add `collectStylingManifest()` in `dx-styles/manifest`, which makes one JSON file of what a library lets others style.

- A library builds with WyW's `outputMetadata: true`, passes the parsed `.wyw-in-js.json` files to the function and writes the result. The file has the parts with the selectors of their states, the custom properties of the contracts with their descriptions, and the custom properties that each theme sets, with its conditions. Documentation pages, editors and tests read it without dx-styles. Its type is `StylingManifest`.
- The text does not depend on the names or the order of the files, or on the tool that built them. Within 2.x it only gains fields.
- An error lists every name that stands for two things in the library, such as a block that two modules declare, with both modules.
- The JavaScript and the CSS of a build do not change.
