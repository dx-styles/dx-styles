---
"dx-styles": major
---

**Breaking** in builds without stylis, that is with WyW's `preprocessor: "none"` or a function of your own: an `@media` key, or another nested key of the same specificity, wins over a declaration that stands after it in the same style, as it does with stylis. In 1.x the later declaration won, and no message says that it changed. The two often meet in a composed style, `css(base, { color: "red" })`, where `base` has an `@media` key with a `color`. The CSS of builds with stylis and of the atomic output is unchanged.

If you want the later declaration to win, give the nested key the same value.
