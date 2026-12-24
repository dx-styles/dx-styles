---
"dx-styles": minor
---

Add `extendParts()`, which adds parts and states to a block that another module or package declares with `defineParts()`.

- `extendParts(select, { popup: { states: ["disabled", "northwindLoading"] }, northwindBadge: { className: "northwind-select__badge" } }, { states: { northwindLoading: { selector: '[aria-busy="true"]' } } })` gives a handle for each part that it lists. `popup` has the class of the block and the states of both, and `northwindBadge` is a new part. `{ ...select, ...northwindSelect }` holds the parts of both.
- As with `defineParts()`, the build writes a plain object in place of the call, which an application reads from the published package. TypeScript reports a state that neither the block nor the call declares.
- A state that the block defines in another way, a `className` on a part that it has already, and a class that it uses are errors. So is a part or a state that the call uses and that another version of dx-styles has published in an unknown form. The error of `createTokenContract()` for such a part in `declaredOn` now has the same text.
- New types: `Extension` and `ExtensionMeta`, in `dx-styles/test-support` too.
