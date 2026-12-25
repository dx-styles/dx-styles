---
"dx-styles": major
---

**Breaking:** a variable in the place of a key is an error. In `css({ [gap]: "8px" })`, where `gap` comes from `createVar()` or is a leaf of a token contract, the key is the reference `var(--gap)` and not the name `--gap`. 1.x wrote the declaration `var(--gap):8px` without a message: browsers drop it, and a build that minifies the CSS may stop at it without naming the style. The same holds in recipes, slot recipes, `keyframes()` and the option `extra` of a theme, and without the build plugin. The error names the call and the key. Write `css({ ...setVar(gap, "8px") })`.
