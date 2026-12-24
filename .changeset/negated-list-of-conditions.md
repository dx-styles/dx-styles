---
"dx-styles": patch
---

Build a style in the atomic output that sets one property under a condition and under a `:not(:is(…))` which lists that condition, such as `&[data-side="top"]` and `&:not(:is([data-side="top"], [data-side="bottom"]))`. No element matches both, but the build took them for conditions that can meet, and stopped.
