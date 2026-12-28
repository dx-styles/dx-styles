---
title: "How to style a UI kit that others can restyle"
description: Every application restyles the UI kit it uses. Four practices for a kit that is ready for it, whatever CSS tool you write it with, and what dx-styles 2.0 checks for you.
date: 2026-12-28
---

If your application uses a UI kit, it probably has a rule like this one:

```css
.toolbar > div > div:nth-child(2) > span {
  color: crimson !important;
}
```

Someone needed a check mark in the brand color. The kit had no name for the check mark, and its styles were hard to override, so they copied a path from the inspector and added `!important`. It works until the kit's next release.

dx-styles 2.0 is out today, and most of it is about this rule. In 2.0 a kit declares in its code which styles are public, and TypeScript and the build check that code.

While working on it, we wrote down [eight practices](/docs/#style-a-ui-kit) for styling a kit that others will restyle. They start from plain CSS, so you can use them with any tool. Here are the four that I would start with.

## Put the kit in one layer

An application wants a dark popup in your select. It adds a class and writes one rule, and the popup stays white. The kit's selector has two conditions, and the application's has one:

```css
/* the kit */
.acme-select__popup[data-size="md"] { background: white; }

/* the application */
.my-popup { background: black; }
```

<!--demo one-layer-->

With the kit's CSS in a cascade layer, the application's plain rule wins every time. The kit is the default, and the application has the last word.

An application that has layers of its own, such as those of Tailwind CSS, adds one line and says where the kit goes:

```css
@layer properties, theme, base, acme, components, utilities;
```

If that line is missing, nothing fails. With Tailwind CSS, either its reset takes the padding off your components, or its utilities stop working on them. In 2.0 a kit names its layer with one option, and `checkCascade()` prints the missing line in the console during development. [More on layers](/docs/ui-kit-one-layer/).

## Name the parts

The rule at the top of this post exists because the check mark had no name. Give each part of a component a class that will stay, and let the build generate the rest:

```ts
export const select = defineParts("acme-select", {
  root: {},
  popup: {},
  itemIndicator: {},
});

export const selectStyles = slotRecipe({
  parts: select,
  slots: ["scrollFade"],
  base: { popup: { padding: "8px" }, scrollFade: { height: "16px" } },
});

selectStyles().itemIndicator; // "acme-select__item-indicator"
selectStyles().scrollFade; // "selectStyles_s1wftnb5__scrollFade"
```

The check mark is public, and the element that fades the scrolled list is not. The application can now write `.acme-select__item-indicator`, and you can still rebuild the markup around it.

A part is an element that a designer has a word for. If you aren't sure, leave the name out: you can add it later without breaking anyone. [More on names](/docs/ui-kit-public-names/).

## Show states as attributes

The application should be able to style an open popup without asking your component for another prop. Put the state in the markup, but watch how you write it:

```tsx
<button data-open={open} />
```

For a closed select, React writes `data-open="false"`. The selector `[data-open]` matches it, because it asks only whether the attribute is there. The select looks open all the time.

Leave the attribute out when the state is off, or give it real values, such as `data-state="open"` and `data-state="closed"`. In 2.0 the states of a part are typed, so `select.popup.is.opened` doesn't compile, and the editor suggests `open`. [More on states](/docs/ui-kit-states/).

## Publish a variable for a shared value

With the kit in a layer, one rule turns the buttons teal:

```css
.acme-button { background: teal; }
```

It turns all of them teal: hovered, pressed and disabled too. The rule beats everything that the kit says about the background.

If a value shows up in several states, give the application a variable, and make the other shades from it:

```css
.acme-button {
  background: var(--acme-button-bg, var(--acme-accent));
}
.acme-button:hover {
  background: color-mix(in oklab, var(--acme-button-bg, var(--acme-accent)), black 15%);
}
```

Now `--acme-button-bg: teal` changes the color, and the states stay different. In 2.0 a contract writes the default into every reference for you. [More on variables](/docs/ui-kit-variables/).

## What 2.0 adds for this

None of these ideas is ours. [Radix](https://www.radix-ui.com/primitives/docs/guides/styling) and [Base UI](https://base-ui.com/react/handbook/styling) show states in data attributes, and [MUI](https://mui.com/material-ui/customization/css-layers/) and [Mantine](https://mantine.dev/styles/mantine-styles/) can put their styles in a layer. In dx-styles 2.0 they are part of the styling API, so every kit built with it can have them:

| A kit can now | With |
| --- | --- |
| live in one layer, in the right order inside | the `cascade` option |
| find a wrong layer order on the page | `checkCascade()` |
| declare its public parts and states | `defineParts()` |
| let plain CSS select a variant | `variantAttributes()` |
| work without a theme | defaults in token contracts |
| switch themes by an attribute or a media query | `createGlobalTheme()` |
| review its public names as a file | `collectStylingManifest()` |

An application doesn't have to write dx-styles to use any of it. It gets classes, attributes, variables and one layer, and styles them with plain CSS, CSS Modules or Tailwind CSS.

If it does write dx-styles, it gets type checks too. It imports the same parts and variables that the kit is written with:

```ts
import { select, selectVars } from "acme";
import { assignVars, css } from "dx-styles";

export const popup = css({
  ...assignVars(selectVars, { gap: "12px" }),
  [select.popup.is.open]: { outline: "2px solid black" },
});
```

When the next version of the kit renames one of them, this code doesn't compile. [More on exported names](/docs/ui-kit-exported-names/).

## What it costs

A public name is a promise. You can't rename a part in a minor version any more, so publish fewer than you think you need.

The `cascade` option works with the default output. If you use the [atomic output](/blog/atomic-css-in-dx-styles/), you have to choose, because atoms stay outside layers.

And if you write styles for one application and don't ship a kit, 2.0 changes less for you: stricter types, and build errors for mistakes that 1.x let through.

## Coming from 1.x

Nothing in the list above turns on by itself. These changes do affect an upgrade:

- Generated class names are new. CSS and snapshot tests that contain them need an update.
- The build stops on code that 1.x accepted and got wrong, such as an unknown option, an unclosed bracket or a number without a unit on a custom property. The message says what to write.
- `$rtl: true` writes logical properties: `paddingLeft` becomes `padding-inline-start`. If two styles set the same side of an element, both need `$rtl` now. If you build for older browsers, check [your build targets](/docs/rtl/#browsers-and-build-targets), because some builds rewrite these properties.
- If your kit moves to 2.0 and an application that uses it stays on 1.x, that application needs 1.7.2 or later. Older versions drop the values that it gives to tokens with a default, and the build doesn't say so.

The [migration guide](/docs/migration-from-1.x/) has the full list. For six months after this release, 1.x still gets fixes for regressions and security problems.

```sh
npm install dx-styles@2
```

If you maintain a kit, start with [the first practice](/docs/ui-kit-public-names/). All you need for it is a list of your components.

---

*Anton Evzhakov maintains Linaria and is the author of wyw-in-js, the zero-runtime engine behind Linaria and MUI's Pigment CSS. He builds dx-styles.*
