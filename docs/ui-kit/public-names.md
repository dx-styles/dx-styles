# Decide what is public before the first release

An application styles whatever it can select. Give stable names to the elements, states and variables that you are ready to keep, and let the build name everything else.

## What happens without it

Someone wants the check mark in your select to have their brand color. The check mark has no name, so they open the inspector and copy what they see. That is either a path through the markup or a generated class:

```css
.toolbar > div > div:nth-child(2) > span:first-child { color: crimson; }
.indicator_h7k2p { color: crimson; }
```

In the next version you add a wrapper for scrolling, or move the styles to another file. Both selectors miss. Your tests pass, their build passes, and the color is gone.

<!--demo public-names-->

## In plain CSS

Four kinds of names belong to the public side of a component:

| What | Example |
| --- | --- |
| its parts | `.acme-select__popup` |
| their states | `[data-state="open"]` |
| the variants that applications restyle | `[data-size="sm"]` |
| its variables | `--acme-select-gap` |

Everything else gets a class that no one would type by hand, from CSS Modules or any other tool that generates names.

A part is an element that a designer has a word for: the popup, an option, the check mark. A wrapper that only scrolls or measures is not. Put the class on every part, even on one that your kit doesn't style, because someone else will.

If you aren't sure about a name, leave it out. You can add it in a minor version, but you can take it back only in a [major one](./review-names.md).

Write the whole name into each class. `.acme-select__popup` finds the popup anywhere. `.acme-select .popup` loses it as soon as the popup renders in a portal, outside the select.

## With dx-styles 2.0

`defineParts()` declares the public side, and a recipe over the parts keeps the two sides apart:

```ts
export const select = defineParts("acme-select", {
  root: {},
  popup: {},
  itemIndicator: {},
});

export const selectStyles = slotRecipe({
  parts: select,
  slots: ["scrollFade"],
  base: {
    popup: { padding: "8px" },
    scrollFade: { height: "16px" },
  },
});
```

The element gets both classes, and a private one gets only the generated class:

```ts
selectStyles().popup; // "acme-select__popup selectStyles_s1wftnb5__popup"
selectStyles().itemIndicator; // "acme-select__item-indicator"
selectStyles().scrollFade; // "selectStyles_s1wftnb5__scrollFade"
```

The kit's own rules use the generated classes, so you can rewrite them without touching a public name.

In a slot recipe that you already have, replace the slots with `parts: select`, and leave only the private ones in `slots`. If the parts are declared in a module of their own, the generated classes and their rules stay as they were. Only the order of the rules may change.

## Where names surprise you

- Two kits on one page share one space for names. Start every class, variable and theme with the name of the kit.
- A class that your documentation mentions is public, whatever you meant by it. So is one that you gave someone in an issue.
