---
"dx-styles": minor
---

Add `defineParts()`, which declares the public classes of a component and the states that it shows in attributes.

- `defineParts("acme-select", { root: { states: ["disabled"] }, popup: { states: ["open", "side"] } }, { states })` gives a handle for each part. `className` is `acme-select` for `root` and `acme-select__popup` for `popup`, or the `className` that the part declares. `is`, `not` and `when` hold a selector for each state, for use as keys in `css()` and recipes: `select.popup.is.side.top` is `&[data-side="top"]`.
- A state is the presence of an attribute, one value of it, or one of a list of values. The components of a library may share one vocabulary, typed with `StateVocabulary`. TypeScript reports a state that a part does not list and a value that a state does not have.
- The build writes a plain object in place of the call, and no CSS. An application reads the parts of a published library without running it, also under WyW's `eval.strategy: "static"`. A wrong call gives one error in the build, without the plugin and in `dx-styles/test-support`.
- The error for an object in a style key also says what to write for a state that has a list of values.
- New types: `Block`, `BlockMeta`, `Part`, `PartSpec`, `PartSpecs`, `StateEntry`, `StateSelectors` and `StateVocabulary`, in `dx-styles/test-support` too.
