---
"dx-styles": patch
---

A style gives the same result in builds with stylis and without it. With WyW's `preprocessor: "none"` or a function of your own, a declaration after an `@media` key, or after another nested key of the same specificity, won over it. With stylis the nested key wins. The two often meet in a composed style, `css(base, { color: "red" })`, where `base` has an `@media` key with a `color`. dx-styles now writes the declarations of a style before its nested keys in every build. The CSS of builds with stylis and of the atomic output is unchanged.

If you build without stylis and want the later declaration to win, give the nested key the same value.
