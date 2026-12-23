---
"dx-styles": patch
---

Under `cascade` with stylis, more `:global()` keys that build into wrong CSS are build errors that name the key and the fix: `&` anywhere but at the start of a selector below a `":global() .acme-chip"` key, also `":dir(rtl) &"` there in a style with `$rtl`; `&` inside `:global(…)`; a `:global(` whose bracket never closes; and a quote or a round bracket without its pair in a comment inside `:global(…)`.
