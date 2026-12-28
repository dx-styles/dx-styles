# Authoring Styles

Use `css(...)` for deterministic style objects and composition.

```ts
import { css } from "dx-styles";

const focusRing = css({
  "&:focus-visible": {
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

A later argument sets a property anew in the place where it first stood, as the spread `{ ...a, ...b }`
does. So a shorthand does not replace a longhand that came after it. Set the longhand again, with a
value, since `undefined`, `null` and `false` change nothing:

```ts
const spaced = css({ margin: 8, marginTop: 20 });

export const wrong = css(spaced, { margin: 0 }); // margin: 0; margin-top: 20px
export const right = css(spaced, { margin: 0, marginTop: 0 }); // margin: 0; margin-top: 0
```

The block of a state or an at-rule also keeps its place, but a later argument merges into it, where
the spread would replace it:

```ts
const link = css({ "&:hover": { color: "blue", textDecoration: "underline" } });

export const quiet = css(link, { "&:hover": { color: "gray" } }); // on hover: gray and underlined
```

Begin a key for a state of the element with `&`. `":focus-visible"` alone selects the descendants of
the element, as in nested CSS.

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

A key may be computed from a string, such as a constant or a [state of a part](./parts.md#handles):

```ts
import { css } from "dx-styles";

const wide = "@media (min-width: 40em)";

export const form = css({
  display: "grid",
  [wide]: { gridTemplateColumns: "1fr 1fr" },
});
```

A variable from `createVar()` or a token contract is no key: `[gap]` is the text `var(--gap)`, and the
build stops at it. To give the variable a value in a style, spread `setVar()`:
`css({ ...setVar(gap, "8px"), display: "grid" })`.

The result of `css()` or `recipe()` is no string during the build. In a key, as in
`` [`.${parent} &`] ``, or nested as a value it fails the build. Group coordinated elements with a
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

The CSS of a handle comes with its component. An application that does not render the component also
writes `import "acme/button";`, if the library
[exports that module](./publishing-a-library.md#packagejson).

TypeScript knows the axes, the values and the slots of the recipe: `buttonHandles.variants.sizze` is
an error, and an editor lists the right names. The annotation is optional. Its argument is what the
recipe takes, `RecipeVariantProps<typeof button>`, and not `typeof button`. The type for a slot
recipe is `SlotRecipeStyleHandles<"root" | "title", RecipeVariantProps<typeof card>>`, and a slot that
the recipe does not have is an error. The handle of a slot may be `undefined`, which `css(...)` takes.

`css(...)` reads the handles of a recipe from a built library. In the package that makes them, the
build stops: a recipe has its classes only in built code. There, declare the shared style with
`css(...)` and pass it to both.

The fields inside a handle are reserved for the extractor.
