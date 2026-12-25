---
"dx-styles": minor
---

In development, a call that the build plugin did not process warns in the console and names its place. Such a call returns a class that no CSS has, or a name that is not the one in the CSS, and nothing said so. `css()`, `keyframes()`, `recipe()`, `slotRecipe()`, `createVar()`, `createTheme()` and `createGlobalTheme()` warn once each, where `NODE_ENV` is `development`. Tests and `dx-styles/test-support` print nothing, and a production bundle does not hold the message. See [A class without CSS](https://github.com/dx-styles/dx-styles/blob/main/docs/getting-started.md#a-class-without-css).
