---
"dx-styles": minor
---

`defineParts()` takes states on selectors, for components that show a state in a class or a pseudo-class, and states of one part.

- `{ selector: ":focus-visible" }` gives `&:focus-visible`, `&:not(:focus-visible)` and `.acme-select:focus-visible`. The selector is one compound of classes, pseudo-classes and attribute selectors; lists and combinators stand in brackets, as in `:is(:disabled, .is-disabled)`. A text that a build would change, such as `:read-only`, which WyW moves behind the other rules of a style, or whose brackets are not complete, is an error.
- `localStates` declares states of one part, so that two parts may have a state of one name with different selectors.
