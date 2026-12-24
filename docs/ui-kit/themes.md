# Let a theme set text and background, and reach the popup

A theme that only changes variables works on the whole page and breaks on a part of it. Let it set `color`, `background` and `color-scheme` too, and put it on everything that renders outside the themed section.

## What happens without it

The page is light, and one section is dark:

```css
body { color: var(--acme-text); }
.acme-dark { --acme-surface: #1b1b1b; --acme-text: #f3f3f1; }
```

The cards in the section turn dark, and their text stays black. `body` took its color from the light theme, and the section inherits that color, not the variable behind it.

Then someone opens a select in the dark section. Its popup renders in a portal, at the end of `body`, so it is light.

<!--demo themes-->

## In plain CSS

Let the class of the theme apply its own values:

```css
.acme-dark {
  --acme-surface: #1b1b1b;
  --acme-text: #f3f3f1;
  color: var(--acme-text);
  background: var(--acme-surface);
  color-scheme: dark;
}
```

`color-scheme` is for the parts that the browser draws: scrollbars, date pickers, the caret.

For the popup you have two ways out. If it renders in a portal, put the class of the theme on it, and let the kit do that, since people forget. If it is a `<dialog>` or an element with `popover`, you don't need a portal. The browser shows it above the page, and it stays where it is in the markup, with the variables of its section.

## With dx-styles 2.0

`extra` holds the declarations that aren't tokens:

```ts
export const dark = createTheme(
  tokens,
  { surface: "#1b1b1b", text: "#f3f3f1", accent: "#7aa7ff" },
  {
    name: "acme-dark",
    extra: {
      color: tokens.text,
      backgroundColor: tokens.surface,
      colorScheme: "dark",
    },
  },
);
```

`name` keeps the class as you write it, so an application can use it in its markup. `createGlobalTheme()` does the same for an attribute or for the whole page:

```ts
createGlobalTheme('[data-acme-theme="dark"]', tokens, darkValues, { sublayer: "themes" });
```

## Where themes surprise you

- An application that sets a token on `:root` turns off the theme on `<html>` for that token. Its rule is outside layers, so it beats the kit's theme class, and light and dark get one value. It should set the token once for each theme: `.acme-dark { --acme-accent: … }`.
- High contrast isn't a third theme beside light and dark. People use it with both. Give it a layer of its own after the themes, so that it wins over either.
