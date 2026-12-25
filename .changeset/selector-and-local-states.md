---
"dx-styles": minor
---

`defineParts()` takes states on selectors, for components that show a state in a class or a pseudo-class, and states of one part.

- `{ selector: ":focus-visible" }` gives `&:focus-visible`, `&:not(:focus-visible)` and `.acme-select:focus-visible`. The selector is one compound; lists and combinators stand in brackets, as in `:is(:disabled, .is-disabled)`. A pseudo-class that some browser does not know, or that a build changes, is an error: see [States on selectors](https://github.com/dx-styles/dx-styles/blob/main/docs/parts.md#states-on-selectors).
- `localStates` declares states of one part, so that two parts may have a state of one name with different selectors.
