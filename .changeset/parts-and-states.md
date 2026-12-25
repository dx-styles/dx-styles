---
"dx-styles": minor
---

Add `defineParts()`, which declares the public classes of a component and the states that it shows in attributes. See [Parts and states](https://github.com/dx-styles/dx-styles/blob/main/docs/parts.md).

- `defineParts("acme-select", { root: { states: ["disabled"] }, popup: { states: ["open", "side"] } }, { states: { disabled: true, open: true, side: ["top", "bottom"] } })` gives a handle for each part. `className` is `acme-select` for `root` and `acme-select__popup` for `popup`, or the `className` that the part declares. `is`, `not` and `when` hold a selector for each state, for use as keys in `css()` and recipes: `select.popup.is.side.top` is `&[data-side="top"]`.
- A state is the presence of an attribute, one value of it, or one of a list of values. The components of a library may share one vocabulary, typed with `StateVocabulary`. TypeScript reports a state that a part does not list and a value that a state does not have.
- A `/** */` comment on the line above a part or a state shows in the editor where its handle is read. See [Handles](https://github.com/dx-styles/dx-styles/blob/main/docs/parts.md#handles) for a library that keeps its vocabulary in a module of its own.
- The build writes a plain object in place of the call, and no CSS. An application reads the parts of a published library without running it.
- New types: `Block`, `BlockMeta`, `Part`, `PartSpec`, `PartSpecs`, `StateEntry`, `StateSelectors` and `StateVocabulary`, in `dx-styles/test-support` too.
