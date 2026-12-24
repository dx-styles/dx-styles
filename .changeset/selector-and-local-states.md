---
"dx-styles": minor
---

`defineParts()` takes states on selectors, for components that show a state in a class or a pseudo-class, and states of one part.

- `{ selector: ":focus-visible" }` gives `&:focus-visible`, `&:not(:focus-visible)` and `.acme-select:focus-visible`. The selector is one compound of classes, attribute selectors and the pseudo-classes that Chromium, Firefox and Safari know and whose meaning builds keep; lists and combinators stand in brackets, as in `:is(:disabled, .is-disabled)`. Any other text is an error, such as a misspelled pseudo-class, or `:read-only`, which WyW moves behind the other rules of a style.
- `localStates` declares states of one part, so that two parts may have a state of one name with different selectors.
