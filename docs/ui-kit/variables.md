# Give people a variable, not just a property

When one value shows up in several states of a component, publish a variable for it. An application sets it once, and hover, pressed and disabled still look right.

## What happens without it

Someone wants teal buttons. With the kit in a [layer](./one-layer.md), one plain rule is enough:

```css
.acme-button { background: teal; }
```

It is enough for every state. Hover is the same teal, and so is a disabled button, because the application's rule beats all of the kit's rules for the background, including the ones it didn't mean to change.

<!--demo variables-->

## In plain CSS

Read the variable in each rule that needs the color, and make the other shades from it:

```css
@layer acme {
  .acme-button {
    background: var(--acme-button-bg, var(--acme-accent));
  }
  .acme-button:hover {
    background: color-mix(in oklab, var(--acme-button-bg, var(--acme-accent)), black 15%);
  }
  .acme-button:disabled {
    background: #ddd;
  }
}
```

The application sets the variable and leaves the states to you:

```css
.acme-button { --acme-button-bg: teal; }
```

You don't need a variable for every property. The application can set `padding` or `font-weight` itself, since no other state of the button changes them. A variable pays off when several states or several parts share the value.

## With dx-styles 2.0

A contract names the variables of a component and writes the default into every reference:

```ts
export const buttonVars = createTokenContract(
  {
    bg: {
      $default: tokens.accent,
      $description: "Background. Hover and pressed are made from it.",
    },
  },
  { prefix: "acme-button" },
);

export const button = recipe({
  base: {
    backgroundColor: buttonVars.bg, // var(--acme-button-bg, var(--acme-accent, #0b5fff))
    "&:hover": { backgroundColor: `color-mix(in oklab, ${buttonVars.bg}, black 15%)` },
    "&:disabled": { backgroundColor: "#ddd" },
  },
});
```

For a value that is known only at run time, `assignVars()` gives an inline style, and TypeScript knows the names:

```tsx
<Button style={assignVars(buttonVars, { bg: customer.color })} />
```

## Where variables surprise you

- Don't set the variable on the component in the kit's own CSS. With `.acme-button { --acme-button-bg: blue }`, a value that an application sets on a sidebar never reaches the buttons inside: the button's own value is closer. Keep the default in the reference, as above.
- A value on a section reaches every button in it, however deep. That is often the point, but say it in the documentation.
