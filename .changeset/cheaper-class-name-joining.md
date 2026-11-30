---
"dx-styles": patch
---

Join class names with less work at render time. `cx` now reads the atom key of each class once instead of twice, and runtime recipes and slot recipes parse each of their class strings once and reuse the result on later calls. The joined class names are the same as before.
