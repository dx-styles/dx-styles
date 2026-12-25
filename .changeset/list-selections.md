---
"dx-styles": major
---

**Breaking:** a list or an object as the value of a variant selects nothing, no class and no default, as an undeclared string does. 1.x read it as text, so `button({ size: ["sm"] })` gave the class of `sm`, while `button({ size: ["sm", "lg"] })` gave none. The types refuse both, in 1.x too, so only code without type checks meets the change. Pass the value itself: `button({ size: "sm" })`.
