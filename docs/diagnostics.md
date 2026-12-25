# Diagnostics

A library built with [`cascade`](./wyw-integration.md#the-cascade-option) never names the
application's layers, so the page's layer order comes from
[the statement that the application writes](./using-a-library.md#the-applications-statement).
When that statement is missing or wrong, the page breaks without an error: with Tailwind CSS, for
example, the preflight resets the library's components when the library's CSS loads first, and
utilities lose to them when it loads last.

`checkCascade()` finds this in development. It reads the page's stylesheets, changes nothing, and
says which statement to add.

## The call

The library calls it once in the browser, with its own layer and the application layers that its
layer belongs after and before:

```ts
import { checkCascade } from "dx-styles/diagnostics";

if (process.env.NODE_ENV === "development") {
  checkCascade({
    layer: "acme",
    anchors: { after: ["theme", "base"], before: ["components", "utilities"] },
  });
}
```

In React, for example, the call goes in an effect of the library's provider. The anchors live in
this call alone: `cascade` in the build config has no such key. An anchor that no stylesheet
declares is ignored, so the same call serves applications with Tailwind CSS and without it.

- **Compare with `"development"`, not `!== "production"`.** Jest, Vitest and `bun test` set
  `NODE_ENV` to `test`. Where the test DOM can be checked, a test that loads no CSS would report a
  missing layer. A production build that replaces `process.env.NODE_ENV` drops the call, and the
  module with it.
- **Call it after hydration, on a page that renders the library.** With a wrong import order, React
  Router and SvelteKit in development paint the page right at first and wrong after hydration.
- **Nuxt 4 in development:** on a route that does not load the library's JavaScript, the library's
  server-rendered links stay ahead of the application's CSS. The check would report `layer-order`
  there, and the build does not have the problem.
- **Angular:** call it in `afterNextRender`, which runs only in the browser.

The options:

- `layer`: the library's layer, as in `cascade.layer`. It may be dotted (below).
- `anchors`: `after` and `before`, lists of top-level layers: the application's, and the library's
  other ones.
- `root` (default `document`): a document, or a shadow root, which has a layer order of its own.
- `output` (default `"console"`): print each problem once with `console.warn`; `"return"` prints
  nothing. Both return the report.

The options are closed. An unknown key, an unknown key in `anchors` or another `output` throws a
`TypeError`, also without a DOM, and so does a `layer` that is not a name or an anchor list that is
not a list of names. A misspelled `anchors` therefore cannot turn the check off, and a build's
`cascade` config does not spread into the call when it has any key but `layer`:

```ts
checkCascade({ layer: cascade.layer, anchors });
```

With valid options the check never throws.

## The report

```ts
const report = checkCascade({ layer: "acme", anchors, output: "return" });
```

- `supported`: `false` when the check could not run. The lists are then empty, and nothing is
  printed.
- `order`: the page's named top-level layers, in the order the browser gives them.
- `problems`: what is wrong (next section).
- `unreadable`: the stylesheets that a script may not read, such as those of another origin. The
  check skips them.

### `layer-order`

The library's layer is not after its `after` anchors and before its `before` anchors. `statement` is
the statement to write as the first rule of the first stylesheet that the application loads. It
keeps every other layer of the page where it is, so check their places too:

```css
@layer properties, theme, base, acme, components, utilities;
```

When the anchors are out of order themselves, such as `utilities` before `base`, no place fits, and
`statement` is `null`. The message names two layers that are the wrong way round. One statement has
to put all the layers that the message lists in the order that the library documents.

The check is silent about layers that no anchor names:
[the application's statement](./using-a-library.md#the-applications-statement) orders them all.

On a Tailwind CSS v4 page, the first layer declaration may be Tailwind's own `@layer properties;`,
above the application's statement. Tailwind writes it when a utility in use needs a registered
property (`font-bold`, `shadow-md`). That is not a problem, and `properties` stays first in the
suggested statement.

### `layer-missing`

No rule was found in the library's layer or its sublayers. The library's CSS is not on the page, it
loads later, or `layer` is not the name that the build writes. When some stylesheets could not be
read, the message names them.

### `unlayered-reset`

A rule outside every layer that applies to every `button`, `input`, `select`, `textarea` or `a`, as
a reset does, sets margin, padding, border, font, background or color, or all of them with `all`.
Unlayered rules beat every layer, so it restyles the library's components. The problem carries the
rule's `selector`, the `properties` it sets and the `href` of its stylesheet (`null` for an inline
one).

The check asks the browser whether the selector matches such an element that has only a class of its
own, and an `href` on the `a`: `*`, `h1, button`, `:where(button, input)`, `*:where(:not(img))` and
`button:not(.plain)` are reported. A narrower rule is not, although it beats the library where it
applies: `.app button`, `button:hover`, `a:last-child`, `[type="submit"]`, or a rule inside `@scope`
or a style rule.

There are two fixes:

- An application puts its reset into a layer that stands before the library's:

  ```css
  @layer reset, acme, app;
  @import "./reset.css" layer(reset);
  ```

  Next.js with webpack drops a stylesheet that is imported this way: write `@layer reset { … }` around the
  rules of the file instead, see
  [The application's statement](./using-a-library.md#the-applications-statement).

- A library whose own global file has such a rule moves the file into a sublayer before `themes`,
  such as `acme.base`. The name goes into `cascade.sublayers`, and the file opens with the full
  statement of the sublayers:

  ```css
  @layer acme {
    @layer tokens, base, themes, components;
  }
  @layer acme.base {
    button {
      margin: 0;
    }
  }
  ```

### Reading the problems in code

Within 2.x, `CascadeReport` and each problem gain only optional members, `CascadeProblem` may gain
kinds, and a minor may report problems that an earlier 2.x did not find. Every kind has `kind` and
`message`, so end a switch with a default branch that prints `message`. Read `message` before the
switch: the branch then compiles when every known kind is handled, too.

```ts
for (const problem of report.problems) {
  const { message } = problem;
  switch (problem.kind) {
    case "layer-order":
      showStatement(problem.statement);
      break;
    default:
      console.warn(message);
  }
}
```

The types `CheckCascadeOptions`, `CascadeReport` and `CascadeProblem` are exported from
`dx-styles/diagnostics` and from `dx-styles`.

## Other placements

**A dotted layer** is placed by its first segment. With `layer: "vendor.acme"`, the check compares
`vendor` with the anchors, its statement moves `vendor`, and `layer-missing` looks for rules in
`vendor.acme`.

**A library inside Tailwind's `components`** has the layer `components.acme`. Its anchors are the
layers around `components`:

```ts
checkCascade({
  layer: "components.acme",
  anchors: { after: ["theme", "base"], before: ["utilities"] },
});
```

**A trailing layer**, which a library writes by hand after the application's layers, gets a call of
its own:

```ts
checkCascade({
  layer: "acme-final",
  anchors: { after: ["acme", "utilities"] },
});
```

**A library with several top-level layers** calls the check for each one whose CSS the page has
loaded, with its other layers among the anchors; for a layer that is not loaded, the check reports
`layer-missing`. Each report moves only its own layer or has no statement, so call the check with
`output: "return"`, print the full statement that the library documents for a `layer-order` problem,
and `message` for any other.

**A kit built on another kit** belongs between more layers. `after` lists the application's layers
that the base documents and every layer of the kit's `"dx-styles".layers` field but its own.
`before` lists the `before` anchors of the base and each trailing layer of its bases. For northwind,
built on acme:

```ts
checkCascade({
  layer: "northwind",
  anchors: {
    after: ["theme", "base", "acme"],
    before: ["components", "utilities", "acme-final"],
  },
});
```

With `after: ["acme"]` alone, the check would pass a page on which northwind ranks above Tailwind's
utilities, or above acme's trailing layer.

## What it does not check

- **The order of a library's own sublayers.** The modules that dx-styles builds carry their
  statement, but a statement in a file that the library writes by hand is the library's to keep in
  step with `cascade.sublayers` (see [Extra sublayers](./wyw-integration.md#extra-sublayers)).
- **Unlayered rules narrower than a reset** (see [`unlayered-reset`](#unlayered-reset)).
- **Whether an alternate stylesheet is in use.** In Chromium, a stylesheet that does not apply
  because of its `title`, such as `<link rel="alternate stylesheet" title="dark">`, looks to a script
  like one that does, so the check reads it with the others.

## A statement that the library ships

A library may ship the statement for its applications as a file of its own, `layers.css`, that an
application imports before everything else:

```css
@layer properties, theme, base, acme, components, utilities;
```

Prefer a statement that the application writes, since the application knows its own layers. If the
library ships the file, test in a browser that the check reports nothing when `layers.css` loads
first.

## Where the check runs

It runs in browsers with cascade layers. `supported` is `true` only when the root's window has
`CSSLayerBlockRule`, `CSSLayerStatementRule`, `matchMedia` and `CSS.supports`, and the root has
`styleSheets`. It is `false`:

- without a DOM, as in server rendering, and in the server-side DOM of Angular (Domino);
- in happy-dom, up to 21.0.4 at least, which has no layer rules;
- in jsdom before 30, which has no `CSS.supports`;
- in jsdom 30.0 to 31.0 without a stub of `matchMedia`, which jsdom has since 31.1;
- for a shadow root in jsdom before 31, which has no `styleSheets` there.

Test DOMs also differ in what `getComputedStyle` makes of a layered rule:

| DOM              | A rule in `@layer`                                         |
| ---------------- | ---------------------------------------------------------- |
| happy-dom 21     | dropped with its layer                                     |
| jsdom 26.1 to 30 | kept in `document.styleSheets`, ignored in computed styles |
| jsdom 31         | applied                                                    |

jsdom 26.0 to 27.0 also drop a whole stylesheet that has the statement of a library built with
`cascade`, the rules outside layers too.

So a test of computed styles runs in a browser, or in jsdom 31 with the library's CSS loaded.
