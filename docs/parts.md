# Parts and states

A component library gives its elements public classes and shows their states, mostly in attributes.
`defineParts()` declares both in one place. The library uses the result in its markup and its
styles, and an application uses the same result to restyle the component.

```ts
import { defineParts, type StateVocabulary } from "dx-styles";

// The states that the components of the library share.
export const acmeStates = {
  disabled: { attribute: "disabled" },
  open: { attribute: "data-state", value: "open" },
  side: ["top", "bottom"],
} as const satisfies StateVocabulary;

export const select = defineParts(
  "acme-select",
  {
    root: { states: ["disabled"] },
    popup: { states: ["open", "side"] },
    itemIndicator: {},
  },
  { states: acmeStates },
);
```

The library puts the class of a part on its element with a [recipe](#recipes-over-parts) or with
`cx()`, and uses the states as keys of a style:

```tsx
const popup = css({
  opacity: 0,
  [select.popup.is.open]: { opacity: 1 },
  [select.popup.is.side.top]: { marginBottom: "4px" },
});

<div className={cx(select.popup.className, popup)} data-state={state} data-side={side} />;
// class="acme-select__popup popup_1x2y3z"
```

`defineParts()` writes no CSS and no attribute: the component renders the attributes itself. `css()`
takes neither a part nor its class, so join the class with `cx()`. Call `defineParts()` at the top of
a module: in a function that takes the name or the parts as parameters the build fails.

## Style a part from an application

In plain CSS, write a rule on the class of the part: see
[Restyle a component](./using-a-library.md#restyle-a-component).

In `css()`, import the parts from the library, with [dx-styles and its plugin](./getting-started.md)
installed. Most components put the `className` that they are given on their root, and `when` reaches
another part inside the root:

```ts
import { select } from "acme";
import { css } from "dx-styles";

export const wide = css({
  [`& ${select.popup.when.open}`]: { padding: "16px" },
});
// <Select className={wide} />
```

`[select.popup.is.open]` does nothing in such a style: it asks for a root with the state of the
popup.

An element of your own can follow the state of a component around it:

```ts
export const hint = css({
  [`${select.root.when.disabled} &`]: { opacity: 0.5 },
});
// .acme-select[disabled] .hint_4d5e6f { opacity: 0.5; }
```

## Handles

| | Example | Value |
| --- | --- | --- |
| `className` | `select.popup.className` | `acme-select__popup` |
| `selector` | `select.popup.selector` | `.acme-select__popup` |
| `is` | `select.popup.is.open` | `&[data-state="open"]` |
| `not` | `select.popup.not.open` | `&:not([data-state="open"])` |
| `when` | `select.popup.when.open` | `.acme-select__popup[data-state="open"]` |

`is` and `not` are keys for a style of the part itself. `when` is for a style of another element. A
state with a list of values has a selector for each value, and `any` for all of them:
`select.popup.is.side.any` is `&:is([data-side="top"], [data-side="bottom"])`. The state itself,
`select.popup.when.side`, is an object and no selector. TypeScript does not report it in a template
string; the build does. Under WyW's `eval.strategy: "static"` it says that the value could not be
resolved.

A `/** */` comment on the line above a part or a state shows in the editor where its handle is read.
The declarations of a library keep the comments of the module that calls `defineParts()`, and not
those of a vocabulary that it imports. To keep these too, put the parts into a constant with
`as const` and annotate the block: `select: Block<"acme-select", typeof acmeStates, typeof parts>`.

Each selector is one compound without a pseudo-element, so they combine:

```ts
css({
  [select.popup.is.open]: { [select.popup.not.side.top]: { marginTop: "4px" } },
  [`${select.popup.is.open}::before`]: { content: '""' },
});
```

Nest two states of the part, as here. Joined, `${select.popup.is.open}${select.popup.not.side.top}`, they
repeat the class, and the rule weighs one class more.

Put all that a style asks of the elements around it into one key. Join the selectors for two states of
one element, and put a space between two elements, the outer one first. For a state that must not hold,
write `:not()` around `when`, which goes into `:is()` and `:where()` too. `not` would ask the styled
element:

```ts
css({
  [`${select.popup.when.open}${select.popup.when.side.top} &`]: { marginTop: "4px" },
  [`${select.popup.when.open}:not(${select.popup.when.side.top}) &`]: { marginBottom: "4px" },
  [`${select.root.when.disabled} ${select.popup.when.open} &`]: { opacity: 0.5 },
  [`${select.root.when.disabled} + &`]: { opacity: 0.5 }, // an element right after the select
});
```

Do not nest one such key in another. The inner key then stands for the outer element, so two states of
one element match nothing, and nothing reports it.

`${select.root.when.disabled} &` matches each element inside a disabled root, also in a second
component that stands there. It does not match a popup that the page holds outside the root: give
the popup states of its own.

To leave the second component out, write the path of the markup, `${select.root.when.disabled} > &`. If the
path varies, end the scope at the next root:
`@scope (${select.root.when.disabled}) to (${select.root.selector})`. Older browsers do not know `@scope`,
and it needs WyW's stylis and the default output.

## Parts

A key of a part is camel case with one capital letter per word: `linkUrlText`, not `linkURLText`.
The part `root` has the class of the block, `acme-select`. Any other part adds its key in kebab
case: `itemIndicator` has the class `acme-select__item-indicator`. A block needs no `root`.

To keep a class that the library has already published, set `className`:

```ts
defineParts("acme-select", { root: { className: "AcmeSelect" }, item: { className: "AcmeSelectItem" } });
```

The class is written as it is, also with `minifyClassNames`. It is one class that needs no escapes
and does not have the form of an [atomic class](./atomic-output.md). Write it as
text, not as the result of `css()` or `createTheme()`, which `cx()` joins to it. Two parts of a block
may not have one class, not even in another case, which a page in quirks mode does not tell apart.
dx-styles does not compare the classes of two blocks, so give each block a name of its own.

If a union names the parts, end the object of parts with
`as const satisfies Record<SelectPart, PartSpec>`: a missing part is then a type error.

## States

| Entry | The state holds for |
| --- | --- |
| `open: true` | `[data-open]` |
| `open: { attribute: "data-expanded" }` | `[data-expanded]` |
| `open: { value: "true" }` | `[data-open="true"]` |
| `open: { attribute: "data-state", value: "open" }` | `[data-state="open"]` |
| `side: ["top", "bottom"]` | `[data-side="top"]`, `[data-side="bottom"]` |
| `sort: { attribute: "aria-sort", values: ["ascending", "descending"] }` | `[aria-sort="ascending"]`, `[aria-sort="descending"]` |
| `focused: { selector: ":focus-visible" }` | `:focus-visible`: see [states on selectors](#states-on-selectors) |

A name of a state is written as the key of a part, or in kebab case: `"focus-ring"`. An entry that
names no attribute has `data-` and the name in kebab case: `focusRing: true` is
`[data-focus-ring]`. A vocabulary is plain data, so a package can hold one without depending on
dx-styles. Keep `as const`: without it the types do not know the values. Two parts can share a list of
states in the same way, such as a button and the button inside a calendar.

- **Presence.** An attribute that is there with the value `"false"` still matches `[data-open]`.
  React renders `data-open={false}` that way. Leave the attribute out,
  `data-open={open || undefined}`, or give the state a value. `aria-*` attributes often have the
  value `"false"`, so a state on the presence of one is an error. If you mean it, write
  `{ selector: "[aria-busy]" }`. `draggable` and `contenteditable` take `"false"` too, with no
  error: give a state on one of them a value.
- **Values.** A value keeps its case. It is not empty and not `any`, does not start with `$`, has no
  space at either end, and holds no double quote, `\`, `&`, `{`, `/*`, `</`, control character, or
  `:` or `@` before a letter, `-` or `:`. Builds read these in a string too.
- **One attribute.** One part may have two states on one attribute if each has values and they share
  none, as with `data-state="open"` and `data-state="closed"`. On two parts they do not meet.

### States on selectors

A state that a component shows in a class or a pseudo-class has a `selector`:

```ts
const button = defineParts(
  "acme-button",
  { root: { states: ["busy", "disabled"] } },
  {
    states: {
      busy: { selector: ".is-busy" },
      disabled: { selector: ":is(:disabled, .is-disabled, fieldset:disabled *)" },
    },
  },
);

button.root.is.busy; // "&.is-busy"
button.root.not.busy; // "&:not(.is-busy)"
button.root.when.disabled; // ".acme-button:is(:disabled, .is-disabled, fieldset:disabled *)"
```

- It is one compound of classes, pseudo-classes and attribute selectors, on one line. A list, a tag,
  an id and a space stand in brackets, as above.
- Write a class as text. In the build the result of `css()` is an object, and a class of a CSS
  module, such as `styles.disabled`, is `undefined`. A class that needs an escape, such as `md:open`,
  has no selector here.
- An attribute selector is `[data-mode]` or `[data-mode="edit"]`: the value in quotes, no spaces, and
  no flag but `i`, as in `[data-mode="edit" i]`. A string follows the rule for values above.
- The pseudo-classes are those that Chromium, Firefox and Safari know and whose meaning builds keep:
  - of links and focus: `:active`, `:focus`, `:focus-visible`, `:focus-within`, `:hover`, `:link`,
    `:target`, `:visited`;
  - of form fields: `:autofill`, `:checked`, `:default`, `:disabled`, `:enabled`, `:in-range`,
    `:indeterminate`, `:invalid`, `:optional`, `:out-of-range`, `:required`, `:user-invalid`,
    `:user-valid`, `:valid`;
  - of the place in the document: `:empty`, `:first-child`, `:first-of-type`, `:last-child`,
    `:last-of-type`, `:only-child`, `:only-of-type`, `:root`, and `:nth-child()`,
    `:nth-last-child()`, `:nth-of-type()` and `:nth-last-of-type()` without `of`;
  - of elements that open or are custom: `:defined`, `:modal`, `:open`, `:popover-open`, `:state()`;
  - with selectors in brackets: `:has()`, `:is()`, `:not()`, `:where()`. A `:has()` holds no other.
- Any other pseudo-class is an error. A build moves the rules of `:read-only` behind all others of the
  style, copies `:any-link`, `:fullscreen` and `:placeholder-shown` under older names, with which
  `not` can match an element that is in the state, and may turn `:dir(rtl)` into a list of languages.
  - For a read-only field write `{ attribute: "readonly" }`, and for both kinds of links
    `:is(:link, :visited)`.
  - For an empty field or an element in fullscreen, let the component set an attribute of its own.
  - The key of a style takes every selector, such as `"&:dir(rtl)"`, but a build changes it there as
    well. [Right-to-left styles](./rtl.md) says which builds change `:dir()`.
- A build for browsers without `:is()`, such as postcss-preset-env 11 with the browsers `defaults`,
  rewrites an `:is()` inside `:not()`, and `not` can then match too much. Leave such browsers out of
  its targets.
- In the [atomic output](./atomic-output.md) one style may set a property under `is.busy` and
  `not.busy` if the selector is a single class, attribute or pseudo-class. Put a longer one into
  `:is()`: `:is(.is-open:not(:hover))`.

### States of one part

`localStates` declares states of one part, in the same forms. Two parts may use one name for
different selectors:

```ts
defineParts(
  "acme-combo",
  {
    root: { localStates: { disabled: { selector: ".acme-combo-disabled" } } },
    option: {
      states: ["open"],
      localStates: { disabled: { selector: ".acme-combo-option-disabled" } },
    },
  },
  { states: acmeStates },
);
```

A part has no local state with the name of a state that it lists.

## Recipes over parts

`slotRecipe({ parts })` has a slot for each part of a block and puts the class of the part first:

```ts
import { slotRecipe } from "dx-styles";
import { select } from "./parts";

export const selectStyles = slotRecipe({
  parts: select,
  slots: ["scrollFade"],
  base: {
    root: { display: "inline-grid" },
    popup: {
      opacity: 0,
      [select.popup.is.open]: { opacity: 1 },
      [select.popup.is.side.top]: { marginBottom: "4px" },
    },
    scrollFade: { height: "16px" },
  },
  variants: {
    size: {
      sm: { popup: { padding: "4px" } },
      md: { popup: { padding: "8px" } },
    },
  },
  defaultVariants: { size: "md" },
});
```

```ts
const { itemIndicator, root, scrollFade } = selectStyles({ size: "sm" });
// root: "acme-select selectStyles_1x2y3z__root"
// itemIndicator: "acme-select__item-indicator"
// scrollFade: "selectStyles_1x2y3z__scrollFade"
```

- A part without styles, as `itemIndicator` here, has its class too, so an application finds every
  part. The class is written whole, also with `minifyClassNames` and in the
  [atomic output](./atomic-output.md).
- `slots` lists elements of the component's own. They have generated classes only, so an application
  has no name for them. A slot cannot have the name of a part.
- `recipe({ part: select.popup, base: { … } })` styles one part in the same way. It also takes a part
  that an [extension](#add-to-a-block-of-another-module) adds. `parts` takes a block, not an extension.
- A default or a compound variant with a value that `variants` does not have is an error in a recipe
  over parts. Other recipes pass it and add no class.
- A style handle that `createRecipeStyleHandles()` or `createSlotRecipeStyleHandles()` makes of such a
  recipe brings the class of the part. An element styled with `css(handles.slots.popup, { … })` has
  that class too, so an application finds it as the part, and rules for the part apply to it. A library
  that moves a published recipe to parts changes this for everyone who uses its handles.
- Handles do not bring the [attributes of variants](#variants-as-attributes). If the recipe declares
  them, put `variantAttributes(selectStyles, { size: "sm" })` on an element with
  `handles.variants.size.sm.popup`. Without them, an application's selectors for the variants of the part
  are wrong there. An axis that you leave out has its default, so take the handle of that value too.
- The type `SlotRecipeConfig` has no `parts`. Write the config in the call, or in a constant with
  `as const` and no annotation.

## Variants as attributes

The class of a part says which element it is, and not which variant it has. A recipe over parts can also
give its variants as attributes, so that an application selects one in plain CSS:

```tsx
import { slotRecipe, variantAttributes } from "dx-styles";
import { createPortal } from "react-dom";
import { select } from "./parts";

export const selectStyles = slotRecipe({
  parts: select,
  variants: {
    size: { sm: { popup: { padding: "4px" } }, md: { popup: { padding: "8px" } } },
    fullWidth: { true: { root: { width: "100%" } } },
  },
  defaultVariants: { size: "md" },
  variantAttributes: ["root", "popup"],
});

function Select({ size, fullWidth }: SelectProps) {
  const classes = selectStyles({ size, fullWidth });
  const attributes = variantAttributes(selectStyles, { size, fullWidth });
  // { "data-size": "md", "data-full-width": "" } for <Select fullWidth />

  return (
    <div {...attributes} className={classes.root}>
      {createPortal(<div {...attributes} className={classes.popup} />, document.body)}
    </div>
  );
}
```

```css
.acme-select__popup[data-size="md"] {
  max-height: 20rem;
}
```

`variantAttributes` in the config lists the parts that carry the attributes, and with
`recipe({ part })` it is `true`. It writes nothing on an element: the component puts what the function
returns on each part of the list. An element in a portal needs its own, since no selector reaches it
from the root. The [styling manifest](./manifest.md) of the library has the selectors to copy.

`variantAttributes` gives no typed selectors. If applications need them, declare the attribute as a
[state with values](#states) in its place, and write it in the component.

| Values of the axis | Attribute | Selectors |
| --- | --- | --- |
| Only `true`, only `false`, or both | `data-full-width=""` for `true`, none for `false` | `[data-full-width]`, `:not([data-full-width])` |
| Any others, also beside `true` and `false` | `data-size="md"` | `[data-size="md"]` |

- A value may be `{}`, for an option whose styles live elsewhere. It gives the attribute and no class.
- An axis without a choice has the attribute of its default. Without a default it has none, so
  `:not([data-full-width])` also matches where neither `true` nor `false` is chosen.
- A value that the axis does not have gives no attribute, as it gives no class. TypeScript reports it.
  In an axis of `true` and `false`, a selector takes the missing attribute for `false`. So `null`, `0` or
  `""` from JavaScript, as in `{ modal: items.length && open }`, matches `:not([data-modal])` without the
  class of `false`. Pass `true`, `false` or `undefined`.
- The name of the attribute is `data-` and the name of the axis with hyphens. The rules for the names
  and the values are those of [states](#states). Two axes with one attribute are an error. So is an axis
  with an attribute that a state of a part in the list has, also inside of brackets, as in
  `:is([data-size="sm"])` or `:has([data-size])`. Rename the axis, or give the state another attribute.
- Two recipes whose classes go on one element may write one attribute, and nothing reports it. The
  element has one value of it, so the selectors in the manifest are wrong for the other recipe. Declare
  `variantAttributes` for that part in one of the two only, or rename the axis in one. The same holds for
  a recipe whose classes you pass to a component of another library that writes such attributes.
- The type of the result is `VariantAttributes`.

An attribute is public API: each part in the list is a promise that later versions keep. These changes of
an axis are then breaking:

- another name for the axis or for one of its values;
- a first value other than `true` and `false`, such as `mixed`, or the last such value taken away. With
  it each value is written as text, `data-checked="false"` too, and `[data-checked]`, which applications
  have copied for `true`, matches every value;
- the default of an axis of `true` and `false` taken away. Its `false` then has no selector in the
  manifest.

So list only the parts that applications have a reason to style by variant. A style of the library itself
needs no attribute. Write it in `variants`, where it follows the choice without one.

## Add to a block of another module

`extendParts()` adds parts to a block that another module or package declares, and states to the
parts that the block has:

```ts
import { select } from "acme";
import { css, extendParts } from "dx-styles";

export const northwindSelect = extendParts(
  select,
  {
    popup: { states: ["disabled", "northwindLoading"] },
    northwindBadge: { className: "northwind-select__badge", states: ["open"] },
  },
  { states: { northwindLoading: { selector: '[aria-busy="true"]' } } },
);

export const popup = css({
  [northwindSelect.popup.is.open]: { opacity: 1 }, // &[data-state="open"], which acme declares
  [northwindSelect.popup.is.northwindLoading]: { cursor: "progress" }, // &[aria-busy="true"]
});
```

The result has a handle for each part that the call lists. A part of the block has its class and its
states there, and those that the call adds. As with `defineParts()`, the build leaves a plain object,
which is published in the same way.

- Recipes for one part in two modules of a library tie, and
  [the order of the stylesheets decides](./recipes.md#which-style-wins). A style under a state wins over
  one without. Otherwise name the part in your key: `` [`&${select.popup.selector}`] ``, or
  `` [`&${select.popup.when.open}`] `` for a state that both have.
- A recipe needs its class on the element. For a part that another module renders, write a rule in the
  style of an element around it, such as the root: `` [`& ${northwindSelect.popup.when.northwindLoading}`] ``.
- Pass a block that is imported or stands in a `const`. A `defineParts()` call in the place of the
  argument stops the build.
- List a state that the block has, as `disabled` above, and do not define it again. A definition with
  other selectors is an error. One with the same selectors becomes an error when the block changes its
  own.
- Begin the keys of your parts and the names of your states with the name of your package, and give
  each new part a `className`. A later version of the block may add a part or a state of any name.
  If it takes yours, your next build stops, except for a part without a `className`: then two
  elements have one class, and nothing reports it. Begin the `data-` attribute of a state in the same
  way: a later version of the block may write `data-size` for a [variant](#variants-as-attributes), and
  nothing compares that with the states of another package.
- For an `aria-*` attribute of a part that is not yours, write a state with a `selector`, as above. A
  state with an `attribute` is an error as soon as the block has a state on the same value. With a
  `selector` both states are then one key, so use only one of them in a style: the last of two equal
  keys replaces the other.
- Let TypeScript infer the type of the result. An annotation with `typeof select` changes with the
  version of `acme` that an application installs, and promises states that your published object does
  not have. Under `isolatedDeclarations` take the annotation that the quick fix of the editor writes:
  it spells the block out.

The result holds a copy of the block's parts, as they were when your package was built. If an
application then updates only `acme`, `northwindSelect.popup` does not have the new states, and its
`any` does not have a new value of `side`: `not.side.any` holds for that value, and nothing reports
it. So an application takes the states of the block from `select.popup`, and yours from
`northwindSelect.popup`.

An application that wants one object with the parts of both writes `{ ...select, ...northwindSelect }`.
Its `popup` is the copy. The spread joins a block with one extension: dx-styles does not compare two,
and if both list one part, the last one wins and the states of the other are not there. Publish the
extension, not the spread: another package can extend neither, and the declarations of the spread
repeat the vocabulary for each part.

## Errors

The types know the states of a part and the values of a state, so a misspelled one does not compile.
Everything else is an error of the call: a name, a value or an attribute outside the rules above, or
an option that dx-styles does not know. `extendParts()` also stops at a part or a state that it uses
and that another version of dx-styles has published in an unknown form. The message is the same in
the build, without the plugin and in `dx-styles/test-support`.
