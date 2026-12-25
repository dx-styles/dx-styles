# Recipes

Use `recipe(...)` when a single element has a base class and a finite set of variant axes.

```ts
import { recipe } from "dx-styles";

export const button = recipe({
  base: {
    alignItems: "center",
    borderRadius: "999px",
    display: "inline-flex",
    justifyContent: "center",
  },
  variants: {
    size: {
      sm: { minHeight: "28px", paddingInline: "10px" },
      md: { minHeight: "36px", paddingInline: "14px" },
    },
    tone: {
      neutral: { backgroundColor: "var(--button-neutral-bg)" },
      accent: { backgroundColor: "var(--button-accent-bg)" },
    },
  },
  defaultVariants: {
    size: "md",
    tone: "neutral",
  },
  compoundVariants: [
    {
      size: "sm",
      tone: "accent",
      css: {
        fontWeight: 700,
      },
    },
  ],
});
```

At runtime, the recipe only selects already extracted classes:

```tsx
<button className={button({ tone: "accent" })}>Save</button>
```

Variant names and values are inferred from the recipe config, so invalid selections fail typecheck.
An unknown key in the config of `recipe()` or `slotRecipe()`, such as `defaultVariant`, is an error,
in the build and without the plugin.

## Which style wins

When styles of one recipe set the same property on the element, the later one in this list wins, in the
order of the config and not of the call:

1. `base`
2. `variants`: an axis over the axes above it
3. `compoundVariants`: an entry over the entries above it

So in `button` a `tone` wins over a `size`. As everywhere in CSS, a more specific selector wins first: a
`"&:hover"` key of the base wins over the plain color of a variant. Repeat the key in the variant to
change it.

Two recipes, or a recipe and a `css()` style, have no such order. With the classes of both on one
element, the order of the stylesheets decides, and it changes with the bundler and the imports. In a
package of your own, write the style as a variant. Between a library and an application,
[cascade layers](./using-a-library.md) decide. In the [atomic output](./atomic-output.md) the last
argument of `cx()` wins.

## Shared styles

A recipe takes the result of `css()` in the place of a style object. To add declarations to a shared
style, bind the result to a constant before the recipe:

```ts
import { css, recipe } from "dx-styles";
import { focusRing } from "./focus";

const base = css(focusRing, { cursor: "pointer" });

export const link = recipe({
  base,
  variants: { tone: { muted: { color: "gray" } } },
});
```

A `css()` call written inside the recipe fails the build, though its types are right.

## A part of a component

`part` puts the public class of a part before the classes of the styles. A part comes from
`defineParts()` or `extendParts()`:

```ts
export const trigger = recipe({
  part: select.trigger,
  base: { cursor: "pointer" },
});

trigger(); // "acme-select__trigger trigger_1x2y3z__base"
```

A slot recipe takes all parts of a component with `parts`: see
[recipes over parts](./parts.md#recipes-over-parts). With `variantAttributes: true`, an application can
select a variant of the part: see [variants as attributes](./parts.md#variants-as-attributes).

## Exposing variants as component props

Use `splitRecipeProps(...)` when a component accepts recipe variants alongside its ordinary props:

```tsx
import type { ComponentPropsWithRef } from "react";
import { cx, type RecipeVariantProps, splitRecipeProps } from "dx-styles";

type ButtonVariantProps = RecipeVariantProps<typeof button>;
type ButtonProps = ButtonVariantProps &
  Omit<ComponentPropsWithRef<"button">, keyof ButtonVariantProps>;

export function Button(props: ButtonProps) {
  const { otherProps, variantProps } = splitRecipeProps(button, props);

  return (
    <button
      {...otherProps}
      className={cx(button(variantProps), otherProps.className)}
    />
  );
}
```

`variantProps` contains the recipe's variant axes, while `otherProps` contains the remaining own
enumerable properties. The input object is not mutated. Omit recipe keys from the element props
before intersecting the types so variant names such as `size` safely override native prop names.
