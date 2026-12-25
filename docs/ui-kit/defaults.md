# Let a component work without a theme

Give every token a default. A component then looks right in a test, in a story and on a page that someone has only half set up, and a theme only changes how it looks.

## What happens without it

The popup takes its background from the theme:

```css
.acme-select__popup {
  background: white;
  background: var(--acme-surface);
}
```

Someone forgets the class of the theme. The popup isn't white, although the first line says so. It is transparent, and the text of the page shows through.

The browser can't skip the second line when it reads the file, because it doesn't know yet that the variable will be missing. When it finds out, the first line is gone, and `background` goes back to its initial value.

<!--demo defaults-->

## In plain CSS

Put the default into the reference:

```css
.acme-select__popup {
  background: var(--acme-surface, white);
  color: var(--acme-text, black);
}
```

This works in any place where the component's CSS is loaded. Its cost is repetition, so let a tool or a mixin write it.

You can also set the defaults once, on `:root`. That is fine for the tokens of the kit, as long as their file always loads. It goes wrong for a variable that is made from another one:

```css
:root {
  --acme-accent: blue;
  --acme-button-bg: var(--acme-accent);
}
.acme-dark { --acme-accent: skyblue; }
```

A button in the dark section stays blue. `--acme-button-bg` got its color on `:root`, where the accent was blue, and the section inherits the result. With `var(--acme-button-bg, var(--acme-accent))` in the button's own rule, it turns sky blue.

## With dx-styles 2.0

`$default` puts the value into every reference:

```ts
export const tokens = createTokenContract(
  { surface: { $default: "white" }, text: { $default: "black" } },
  { prefix: "acme" },
);

css({ backgroundColor: tokens.surface }); // background-color: var(--acme-surface, white)
```

The build refuses a default that would break the rule it lands in, such as a `var()` without the two dashes.

## Where defaults surprise you

- A default hides a gap in a theme. A dark theme that forgets the text color gets a dark surface with black text, and nothing fails. Check the values against the whole contract, defaults included:

  ```ts
  createTheme(tokens, { surface: "#1b1b1b" } satisfies ThemeValuesOf<typeof tokens>);
  // Property 'text' is missing in type '{ surface: string; }'
  ```

- `$default` doesn't set the variable. A `var(--acme-text, gray)` that someone wrote by hand is gray until a theme sets the text. Before your themes start to leave values out, use the token in such places, or [set the defaults on `:root`](../tokens-and-themes.md#global-themes).
- A default is what most people see. Changing it restyles every application that never picked a theme.
