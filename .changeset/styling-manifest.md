---
"dx-styles": minor
---

Add `collectStylingManifest()` in `dx-styles/manifest`, which makes one JSON file of what a library lets others style. See [Styling manifest](https://github.com/dx-styles/dx-styles/blob/main/docs/manifest.md).

- A library builds with WyW's `outputMetadata: true`, passes the parsed `.wyw-in-js.json` files to the function and writes the result. The file has the parts with the selectors of their states, the variants of recipes over parts, the custom properties of the contracts with their descriptions, and what each theme sets, with its conditions. Documentation pages, editors and tests read it without dx-styles. Its type is `StylingManifest`.
- The text does not depend on the order of the files or on the tool that built them.
- The format of the file is experimental: a minor release may rename or remove a field, and `version` then goes up. Within one version the file only gains fields. The function is stable.
- An error lists the names that are declared twice, such as a block in two modules, with both modules.
