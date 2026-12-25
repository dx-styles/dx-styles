---
"dx-styles": patch
---

A build no longer loses what follows a dx-styles call in the same expression. In 1.x `css(base).concat(" is-open")` became the class alone, and `recipe(config)()` the recipe. The element now gets `is-open`, which it did not have before, and no message says so.

At the top level of a module most such builds stop instead, with "base is not a function" (`@wyw-in-js/transform` up to 2.8.1). `css(base).concat(" is-open")` builds there only where `base` is the result of a `css()` call in the same module.

Add a class with `cx()`, and call a recipe where the component renders:

```tsx
export const rootOpen = cx(css(base), "is-open");

const button = recipe(config);

export const Button = () => <button className={button()} />;
```
