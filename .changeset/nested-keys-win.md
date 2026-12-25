---
"dx-styles": patch
---

An `@media` key, or another nested key of the same specificity, now wins over a declaration of the same style in every build, also without stylis. With WyW's `preprocessor: "none"` or a function of your own, a declaration after such a key won over it. The two often meet in a composed style, `css(base, { color: "red" })`, where `base` has an `@media` key with a `color`. dx-styles now writes the declarations of a style before its nested keys in every build. The CSS of builds with stylis and of the atomic output is unchanged.

If you build without stylis and want the later declaration to win, give the nested key the same value.
