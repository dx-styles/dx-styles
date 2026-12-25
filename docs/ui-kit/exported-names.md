# Export the public names as code

If the people who use your kit write TypeScript, export the public names of each component as an object. When a name changes, their compiler tells them, and not a screenshot.

## What happens without it

An application copies the names from your documentation:

```ts
const checkMark = ".acme-select__item-indicator";
```

To TypeScript this is just text. A typo compiles, and so does a name that the next version of the kit no longer has.

<!--demo exported-names-->

## In plain TypeScript

Export an object with the classes, and another one with the variables:

```ts
export const select = {
  root: "acme-select",
  popup: "acme-select__popup",
  itemIndicator: "acme-select__item-indicator",
} as const;

export const selectVars = { gap: "--acme-select-gap" } as const;
```

Use the same objects in the component itself, as in `className={select.popup}`. Then the names that you export are always the names that you render.

Also give the component a prop for the class of each part, such as `classNames={{ popup }}`. A popup in a portal can't be reached from the class on the select, so without the prop an application can style all popups or none.

## With dx-styles 2.0

A kit has these objects already. They are the parts and the contracts that it is written with, and all it has to do is export them:

```ts
export { select } from "./parts";
export { selectVars } from "./vars";
```

The recipe types the `classNames` prop. Leave the [private slots](./public-names.md) out of it:

```tsx
type SelectProps = {
  classNames?: Partial<Omit<ReturnType<typeof selectStyles>, "scrollFade">>;
};

function Select({ classNames }: SelectProps) {
  const classes = selectStyles();

  return <div className={cx(classes.popup, classNames?.popup)} />;
}
```

An application that writes dx-styles too uses the exported objects in its own styles:

```ts
import { select, selectVars } from "acme";
import { assignVars, css } from "dx-styles";

// For one popup: a class for the component's prop.
export const popup = css({
  ...assignVars(selectVars, { gap: "12px" }),
  [select.popup.is.open]: { outline: "2px solid black" },
});

// For every select in the application.
export const checkMarks = css({
  ":global()": { [select.itemIndicator.selector]: { color: "crimson" } },
});
```

After an update that renames the part, this code doesn't compile:

```text
Property 'itemIndicator' does not exist on type 'Block<"acme-select", …>'.
```

The application can have a layer of its own, with `cascade: { layer: "app" }`. It then orders the two in one line: `@layer acme, app;`.

## Where exported names surprise you

- TypeScript checks the name, and not the element that it ends up on. `select.popup.is.open` in a class for the root compiles, and never matches.
- An application that writes plain CSS gets none of this. For it, keep a [list of the names](./review-names.md) in your repository.
- Export the parts first, and think twice about the recipes. With the [style handles](../authoring.md#style-handles) of a recipe, an application can give its own elements the look of your button. From then on, every change of that look is a change in the application too.
