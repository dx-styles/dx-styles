---
"dx-styles": patch
---

`resolveStyle()` of `dx-styles/test-support` names itself and the class that it does not know, such as that of a theme or of your own CSS. It said that `css()` got a wrong argument.
