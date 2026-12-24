---
"dx-styles": patch
---

A build no longer loses what follows a dx-styles call in the same expression. `css(base).concat(" is-open")` became the class alone, and `recipe(config)()` the recipe, without a message. With `@wyw-in-js/transform` up to 2.8.1 such an expression now stops the build. Add a class with `cx()`, and call a recipe where the component renders:

```tsx
export const rootOpen = cx(css(base), "is-open");

const button = recipe(config);

export const Button = () => <button className={button()} />;
```
