# One layer for the kit, placed by the application

Put every rule of your kit into one named cascade layer, and leave the application's layers out of the kit's CSS. An application can then change any style with a plain class, and it decides where the kit goes in one line.

## What happens without it

Someone uses your select and wants a dark popup. They add a class and write one rule:

```css
.my-popup {
  background: black;
}
```

The popup stays white. The kit's rule has two conditions, the class of the popup and its size, so it is more specific:

```css
.acme-select__popup[data-size="md"] {
  background: white;
}
```

Take the size out, and the two rules weigh the same. Now the file that loads last wins. The popup is dark until the select moves to a lazy route, and its CSS arrives after the application's.

<!--demo one-layer-->

People get out of this with a longer selector, which works until the kit adds a condition of its own, or with `!important`, which every later override has to repeat.

## In plain CSS

Wrap the kit's CSS in a layer:

```css
@layer acme {
  .acme-select__popup[data-size="md"] {
    background: white;
  }
}
```

CSS outside layers beats CSS in a layer. The length of the selectors and the order of the files no longer matter, so the one-class rule above wins. Browsers have supported layers since March 2022.

If the application has layers too, as it does with Tailwind CSS, it has to say where the kit goes. This is the first line of its first stylesheet:

```css
@layer properties, theme, base, acme, components, utilities;
@import "tailwindcss";
```

`acme` is the kit, and the other names are Tailwind's own layers.

Without the line, the place depends on which file loads first. We built the same page with Tailwind CSS 4.3 both ways:

| The kit's CSS loads | What breaks |
| --- | --- |
| first | Tailwind's reset removes the padding of the popup |
| last | `p-10` on the popup does nothing |

A browser gives a layer its place when it first sees the name, and no later line moves it. So a kit must not write `base` or `utilities` itself. If its file loads first, it has set the order for the whole page, and the application can't change it.

## Inside the kit

A kit has an order of its own: defaults of the tokens, then themes, then components. Declare it at the top of every CSS file that you ship:

```css
@layer acme { @layer tokens, themes, components; }
```

One shared file with this line isn't enough. Once a bundler splits the CSS, you don't know which file comes first.

## With dx-styles 2.0

Name the layer once, in the build config:

```ts
wyw({ processors: dxStylesProcessors({ cascade: { layer: "acme" } }) });
```

The build puts tokens, themes and components into their layers, and opens every file with the order:

```css
@layer acme { @layer tokens, themes, components; }

@layer acme.components {
  .selectStyles_s11vcd0g__popup {
    background-color: var(--acme-surface);
    border-radius: var(--acme-radius);
  }
}
```

It has no option for the application's layers, so a kit can't set them by accident.

When the application forgets its line, nothing fails. The page just looks wrong. The kit can check for that in development:

```ts
import { checkCascade } from "dx-styles/diagnostics";

if (process.env.NODE_ENV === "development") {
  checkCascade({
    layer: "acme",
    anchors: { after: ["theme", "base"], before: ["components", "utilities"] },
  });
}
```

The console then gives the line to add:

```text
dx-styles: the cascade layer "acme" is in the wrong place:
it belongs after theme, base and before components, utilities,
but the layers come in the order acme, properties, theme, base,
components, utilities. Write this statement as the first rule of
the first stylesheet the application loads:
@layer properties, theme, base, acme, components, utilities;
It moves only "acme"; check the place of every other layer in it.
```

`cascade` works with the default output only. The [atomic output](../atomic-output.md) keeps its classes outside layers.

## Where layers surprise you

- A reset outside layers beats the whole kit. With `button { background: none }` in the application, every button you ship loses its background. The application moves the reset into a layer before yours: `@layer reset, acme;`. `checkCascade()` reports such a reset too.
- `!important` works the other way around. In a layer it beats the application's own `!important`. Leave it out of a kit.
- Moving a published kit into a layer is a breaking change. Overrides that used to lose start to win, and so do resets. Do it in a major version.
