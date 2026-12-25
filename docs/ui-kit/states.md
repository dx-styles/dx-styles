# Show a state as an attribute

When a popup opens, say so in the markup, on the popup itself. An application can then style the open popup in plain CSS, and you don't need a prop for its class.

## What happens without it

The component knows that it is open, and the stylesheet doesn't. So a kit adds `openClassName`, then `disabledClassName`, then one for each side that the popup can open to.

An attribute replaces them all, but it has a trap of its own. This looks right:

```tsx
<button data-open={open} />
```

React writes `data-open="false"` for a closed select. The selector `[data-open]` asks only whether the attribute is there, so the style for the open state is always on.

<!--demo states-->

## In plain CSS

Use what the browser already has: `:disabled`, `:checked`, `:focus-visible`. For the rest, the form of the attribute depends on the state:

| The state | Markup | Selector |
| --- | --- | --- |
| is there or not | `data-open={open \|\| undefined}` | `[data-open]` |
| has several values | `data-side="top"` | `[data-side="top"]` |
| is for screen readers too | `aria-expanded="false"` | `[aria-expanded="true"]` |

ARIA attributes often say `false` out loud, so always select them with a value.

Put the attribute on each part that looks different. A popup in a portal is outside the select, so `[data-open] .acme-select__popup` never matches it.

A variant, such as the size, is not a state. Give it an attribute only where applications have a reason to restyle it.

## With dx-styles 2.0

A part lists its states, and the kit writes its styles with the same names:

```ts
const select = defineParts(
  "acme-select",
  { root: {}, popup: { states: ["open", "side"] } },
  {
    states: {
      open: { attribute: "data-state", value: "open" },
      side: ["top", "bottom"],
    },
  },
);

const popup = css({
  display: "none",
  [select.popup.is.open]: { display: "block" }, // &[data-state="open"]
  [select.popup.is.side.top]: { marginBottom: "4px" }, // &[data-side="top"]
});
```

An application can import `select` and use the same names. A misspelled state doesn't compile:

```text
Property 'opened' does not exist on type
'{ readonly open: string; readonly side: { … }; }'. Did you mean 'open'?
```

A state on an ARIA attribute without a value stops the build:

```text
dx-styles defineParts() state "expanded" is the presence of aria-expanded,
which may be there with the value "false". Give it a value, or write
{ selector: "[aria-expanded]" }.
```

The component still writes the attributes itself. dx-styles checks the selectors, not the markup.

## Where states surprise you

- A third value breaks a yes-or-no state. A checkbox starts with `data-checked` and later becomes `mixed`. `[data-checked]` now matches `mixed` too, in every application that uses it. If a third value is possible, start with values: `data-state="checked"`.
- An attribute is public from the day you ship it, even if you added it for a test.
