---
"dx-styles": minor
---

Add `extendParts()`, which adds parts and states to a block that another module or package declares with `defineParts()`. See [Add to a block of another module](https://github.com/dx-styles/dx-styles/blob/main/docs/parts.md#add-to-a-block-of-another-module).

- `extendParts(select, { popup: { states: ["disabled", "northwindLoading"] }, northwindBadge: { className: "northwind-select__badge" } }, { states: { northwindLoading: { selector: '[aria-busy="true"]' } } })` gives a handle for each part that it lists. `popup` has the class of the block and the states of both, and `northwindBadge` is a new part. `{ ...select, ...northwindSelect }` holds the parts of both.
- A state that the block defines in another way, a `className` on a part that it has already, and a class that it uses are errors.
- New types: `Extension` and `ExtensionMeta`, in `dx-styles/test-support` too.
