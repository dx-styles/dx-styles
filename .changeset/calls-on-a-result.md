---
"dx-styles": patch
---

A build no longer loses what follows a dx-styles call in the same expression. In 1.x `css(base).concat(" is-open")` became the class alone, and `recipe(config)()` the recipe, without a message. Now, with `@wyw-in-js/transform` up to 2.8.1, most such builds stop with "base is not a function". Where `base` is the result of a `css()` call in the same module, the build passes, and the element gets `is-open`, which it did not have before. Add a class with `cx()`, and call a recipe where the component renders:

```tsx
export const rootOpen = cx(css(base), "is-open");

const button = recipe(config);

export const Button = () => <button className={button()} />;
```
