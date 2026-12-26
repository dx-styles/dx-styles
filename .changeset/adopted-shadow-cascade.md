---
"dx-styles": patch
---

Fix `checkCascade()` reporting a missing layer after a shadow host moves between documents. The check now reads rules that still belong to the original window and reports an incorrect layer order when present.
