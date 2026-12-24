# Authoring Styles

Use `css(...)` for deterministic style objects and composition.

```ts
import { css } from "dx-styles";

const focusRing = css({
  ":focus-visible": {
    outline: "2px solid var(--focus-ring)",
    outlineOffset: "2px",
  },
});

export const button = css(focusRing, {
  alignItems: "center",
  borderRadius: "999px",
  display: "inline-flex",
  minHeight: "32px",
  paddingInline: "12px",
});
```

Style objects support nested selectors and at-rules:

```ts
export const panel = css({
  backgroundColor: "Canvas",
  "@media (forced-colors: active)": {
    border: "1px solid CanvasText",
  },
  "&:hover": {
    backgroundColor: "color-mix(in srgb, Canvas, CanvasText 8%)",
  },
});
```

Selector keys must be literal strings. Interpolating a `css()`/`recipe()` result into a selector
key (`` [`.${parent} &`] ``) or nesting one as a style value fails the build: class values cannot
be interpolated into selectors. Group coordinated elements with a
[slot recipe](./slot-recipes.md), or target a literal class or `[data-*]` attribute you own.

Keys and values go into the stylesheet as written. An open bracket, string or comment, as in
`"calc(1px"`, could take the CSS after it along, so it fails the build. So does `//` outside strings
and `url()`, which stylis reads as a comment, and with `preprocessor: "none"` too, since the calls do
not know the preprocessor. dx-styles does not check that browsers know a value.

Use `cx(...)` to join class names at runtime:

```ts
import { cx } from "dx-styles";

export const className = cx(button, isActive && "is-active");
```

## Style handles

A library publishes style handles for applications that build on its styles.
`createRecipeStyleHandles(...)` and `createSlotRecipeStyleHandles(...)` make the handles of a recipe:

```ts
import {
  createRecipeStyleHandles,
  recipe,
  type RecipeStyleHandles,
  type RecipeVariantProps,
} from "dx-styles";

export const button = recipe({
  base: { display: "inline-flex" },
  variants: { size: { sm: { fontSize: 12 }, lg: { fontSize: 16 } } },
});

export const buttonHandles: RecipeStyleHandles<RecipeVariantProps<typeof button>> =
  createRecipeStyleHandles(button);
```

In an application, `css(...)` takes them like any other style:

```ts
import { buttonHandles } from "acme";
import { css } from "dx-styles";

export const toolbarButton = css(buttonHandles.variants.size.sm, { margin: 0 });
```

TypeScript knows the axes, the values and the slots of the recipe: `buttonHandles.variants.sizze` is
an error, and an editor lists the right names. The annotation is optional. Its argument is what the
recipe takes, `RecipeVariantProps<typeof button>`, and not `typeof button`. The type for a slot
recipe is `SlotRecipeStyleHandles<"root" | "title", RecipeVariantProps<typeof card>>`, and a slot that
the recipe does not have is an error. The handle of a slot may be `undefined`, which `css(...)` takes.

`css(...)` reads the handles of a recipe from a built library. In the package that makes them, the
build stops: a recipe has its classes only in built code. There, declare the shared style with
`css(...)` and pass it to both.

The fields inside a handle are reserved for the extractor.
