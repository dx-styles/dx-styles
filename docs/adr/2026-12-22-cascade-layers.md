# Cascade layers for libraries

Status: Proposed (2026-12-22).

## Context

A library built with dx-styles is styled further by its users with plain CSS, CSS Modules, Tailwind CSS or another
CSS-in-JS tool. Their rules should win over the library's without a specificity contest. Cascade layers give that:
every unlayered rule wins over every layered one, and a later layer wins over an earlier one, whatever the
selectors.

dx-styles 1.7 has a `layer` option that wraps every rule in one layer. These things are missing:

- **Order inside the library.** Themes and component rules share the layer, so a theme class and a component rule
  on the same element compete by specificity and order, and so do a theme class and the defaults on `:root`.
- **A fixed order.** dx-styles emits no layer statement. The order of layers comes from the first stylesheet that
  names each layer, and with code splitting the bundler, or the page a user enters first, decides which one that is.
- **A place among the application's layers.** An application that layers its own CSS (Tailwind CSS v4 uses
  `properties, theme, base, components, utilities`) has to put the library's layer between its own.
- **Names that read the same in every library.** If each library invents its sublayers, a developer who knows the
  layers of one library learns the next one's from scratch, in the browser's layers panel and in the statement.
- **A kit built on another kit.** A downstream kit's rules have to beat its base's, whatever order a bundle loads the
  two in, and also when its base is itself built on a third kit.

Facts that shape the decision (each becomes a test; see Evidence):

- A layer keeps the position of its first declaration; a later statement only appends names that are new.
- A nested layer ranks below its parent's own rules for normal declarations; `!important` declarations rank the
  other way.
- With the stylis preprocessor that WyW uses by default, a layer statement written in a rule's text directly before
  a layer block is moved in front of the rule: `.a{@layer x,y;@layer y{color:red}}` becomes
  `@layer x,y;@layer y{.a{color:red;}}`. Followed by plain declarations, the statement lands after the rule instead.
  With `preprocessor: "none"` it stays inside the rule. Browsers ignore a statement there, but Lightning CSS refuses
  it, so a build whose minifier is Lightning CSS (Vite 8's default) fails when a statement stays nested.
- A processor cannot tell which preprocessor the build uses, and WyW does not promise the order of rules in a file.
- Lightning CSS keeps the order of layers written with dotted names, but rewrites the statements: it drops a name that
  a following block declares in the same order and splits the list around blocks. It can reorder sublayers when a
  statement names the parent layer and a block for one of its sublayers is written in nested syntax
  (`@layer a { @layer b {…} }`); this is
  [its open issue 974](https://github.com/parcel-bundler/lightningcss/issues/974).
- Stylis breaks two at-rule keys of a style. WyW renames every inline `@keyframes` rule that has a parent, but renames
  `animation` and `animation-name` values only for names it finds among the siblings of the compiled rule's root, and
  dx-styles' layer wrap moves only top-level `@keyframes` keys out of the layer block. So with a layer (1.7's `layer`,
  or `cascade` below) a `@keyframes` key in a selector key is renamed inside the layer block and its animation never
  runs; without a layer it runs. In an at-rule key it never runs, with or without a layer, unless its name is
  `:global(…)`. Stylis 4.4.0 drops the `@styleset`, `@stylistic` and `@swash` blocks of a `@font-feature-values`
  rule, and the whole rule when no other block is left; `@ornaments`, `@annotation`, `@character-variant` and
  `@historical-forms` survive.
- Without stylis, every at-rule other than `@media`, `@supports`, `@container`, `@layer` and `@starting-style` is not
  allowed inside a style rule (CSS Nesting §3.3), and the browser drops it there. No tool repairs them all, and Vite
  8's default build stops in its minifier on most of them with a message that names neither the style nor the fix.

## Decision

### The option

```ts
import { dxStylesProcessors } from "dx-styles";

processors: dxStylesProcessors({
  cascade: {
    layer: "acme",
    sublayers: ["tokens", "themes", "contrast", "components"], // ascending; default ["tokens", "themes", "components"]
  },
}),
```

- **Roles.** dx-styles fixes three sublayers and their order: `tokens` holds the defaults, `themes` the switchable
  themes, `components` the component styles. Inside `components`, `components.reset` holds the rules a library scopes
  to its own parts. A library cannot rename a role. Its list holds the three role names in this order and may add
  other names anywhere; each name is one CSS identifier, listed once. The example adds `contrast`, a second theme
  axis: a high-contrast theme that must win over the color scheme.
- **The library's layer.** `layer` is the one name applications write in their statement. It may be dotted, such as
  `vendor.acme`: the library's CSS then sits inside an outer layer `vendor` that its users declare and order, and
  dx-styles writes every name in full (`vendor.acme.components`). Layer names follow the rule of the 1.x `layer`
  option: CSS identifiers separated by dots, none of them a CSS-wide keyword. A sublayer name is one identifier.
- **`after`** names the layers of the dx-styles kits this build is built on, as those kits publish them in their
  `package.json` (see "A kit built on another kit").
- **`preprocessor`** tells dx-styles what WyW's preprocessor is: `"stylis"`, the default, or `"none"` (see "The order
  statement").
- **The 1.x option.** `layer: "acme"` stays with its 1.7 output: every rule in that layer, themes included, keyframes
  outside as before, nested layer names as written, and no statement. `cascade` always gives the roles, so
  `sublayers: []` is a build error that names them. A library on a dotted 1.x `layer` keeps it, or moves to `cascade`
  with the same name and gets the roles.
- The option has no place for the application's layers (see "The application's layers").

### Where each call goes

| Call | Default sublayer | Its `sublayer` option may name |
| --- | --- | --- |
| `createGlobalTheme()` | `tokens` | any declared sublayer before `components` |
| `createTheme()` | `themes` | `themes`, or a declared sublayer between `themes` and `components` |
| `css()`, `recipe()`, `slotRecipe()` | `components` | (no option) |
| `@layer reset { … }` inside a style | `<layer>.components.reset`, below every rule of `components` | (no other nested name) |
| `keyframes()` and top-level `@keyframes` | outside layers, as in 1.7 | |

```ts
createGlobalTheme(":root", tokens, lightValues); // acme.tokens

export const dark = createTheme(tokens, darkValues, { name: "acme-dark", partial: true }); // acme.themes

export const contrastMore = createTheme(tokens, contrastValues, {
  name: "acme-contrast-more",
  sublayer: "contrast",
  partial: true,
}); // acme.contrast
```

On one element, `acme-dark` beats the defaults, `acme-contrast-more` beats `acme-dark` where both set a value, and a
component's own declaration beats both.

- Calls reach a sublayer by its name, never by its position in the list. Names after `components` take no call in this
  version. Any other `sublayer` is a build error that names the call's range. Without the build plugin, the root
  entry's theme functions and `dx-styles/test-support` throw the same error for a role name outside the call's range.
  They do not see the build's `cascade` option, so any other name that passes the name rule goes through, and the
  build checks it.
- A global theme stays in `tokens` unless the library names a later sublayer for it. A global theme routed into the
  theme range (`themes`, or a name between `themes` and `components`) is a switchable theme and ranks like a class: a
  theme keyed by an attribute or a media condition, such as a high-contrast theme in `contrast`, then beats a theme
  class of `themes` on the same element. A plain `:root` call routed there ties with a theme class on `<html>`; it is
  written on `:where(:root)`, or the defaults stay in `tokens`. No selector rule tells defaults from themes keyed on
  the root element, so routing never depends on the selector.
- Inside one sublayer, theme rules rank by specificity. dx-styles promises no order between equally specific rules of
  different calls or modules, because WyW does not promise rule order. A theme that must win on the same element goes
  in a later sublayer.
- The role order holds within one build. Across two top-level layers, every rule of the later library beats every rule
  of the earlier one, whatever the sublayer, for normal declarations; a base's `!important` beats them (see "A kit
  built on another kit").
- Layer names are always written in full with dots (`@layer acme.components { … }`), never in nested syntax, which
  Lightning CSS can reorder.

### At-rule keys that stylis breaks

With `cascade` and WyW's stylis preprocessor, two at-rule keys are build errors (without stylis, the rule of "The
order statement" refuses them first; a custom preprocessor that flattens nesting gets the same errors):

- a `@keyframes` key whose name is not `:global(…)`, inside any nested key of a style (a selector key, or an at-rule
  key such as `@media`, `@supports`, `@container` or `@layer`): `dx-styles: <place> uses "<key>" inside "<parent
  key>". WyW renames a @keyframes rule there but not the animations that use it, so they never run. Write the key at
  the top level of the style, or use keyframes().` A `:global(…)` name is not renamed and runs at any depth.
- a `@font-feature-values` key: `dx-styles: <place> uses "<key>". WyW's stylis preprocessor drops its @styleset,
  @stylistic and @swash blocks, and the rule when no other block is left. Write it in a CSS file inside @layer
  <components layer> { … }.`

With `cascade` and WyW's stylis preprocessor, a selector key that WyW's `:global()` handling breaks is a build error
too. WyW keeps only the selector inside `:global(<selector>)`: it drops the text after it, the text before it unless
the key starts with `&`, every selector nested under it, and the condition of a selector key above it. So the rule
styles the wrong element, or applies without its condition, with no message. A style key at any depth is an error
when any item of its selector list (split at top-level commas):

- holds a non-empty `:global(<selector>)` followed by more text: a pseudo-class, a pseudo-element, a combinator, a
  trailing `&`, or a second `:global(…)`;
- holds text before `:global(` other than a leading `&` or `& `;
- holds a non-empty `:global(<selector>)` and the key's value holds a nested selector key, or `$rtl`, set there or
  inherited, over a declaration that `$rtl` mirrors (its override is a nested selector key);
- holds `:global(` in either spelling, the `":global()"` block included, below a selector key at any depth, whose
  condition WyW drops.

Allowed, with no error: one `:global(<selector>)` key with nothing after it and only declarations and at-rule keys
(`@media`, `@supports`, `@container`) inside; `:global(.acme-a), :global(.acme-b)` (stylis splits the list first);
`& :global(<selector>)` with no nested selector key and no `$rtl`; the `":global()"` block at the top level of a style
or inside at-rule keys, whose nested keys are the selectors; `@keyframes :global(<name>)` keys; `:global(…)` names in
`animation` values.

The messages, the first for a key of the first three forms, the second for a key below a selector key:

- `dx-styles: <place> uses "<key>". WyW keeps only the selector inside :global(…) and drops the rest of the key and
  every selector nested under it, so the rule styles the wrong element. Write the selectors as keys inside a
  ":global()" block ({ ":global()": { ".acme-chip": { … } } }), or, for a condition on an ancestor of this style's
  element, a key without :global() (".acme-dark &").`
- `dx-styles: <place> uses "<key>" inside "<parent key>". WyW drops the parent selector of a :global() rule, so the
  rule applies without its condition. Write the condition into the selectors of a ":global()" block at the top level
  of the style.`

The 1.x `layer` option and builds without `cascade` keep 1.7's output for these keys, with no error; the docs warn
about them.

A `@scope (<root>)` key gives `@scope (<root>) { <the style's selector> { … } }`: it styles the style's element inside
a `<root>`. The docs say so, next to the caveat for builds without stylis.

A later minor may move a `@keyframes` key in a selector key out of the layer, as a top-level one is moved; that
relaxes the first error. The 1.x `layer` option keeps its 1.7 behaviour.

### Nested layers: `reset` only

- Under `cascade`, a style may open one nested layer, `@layer reset { … }`, at any depth of the style (inside `@media`,
  `&:hover` and so on). It lands in `<layer>.components.reset`, always the lowest nested layer of `components`, so a
  library's normalization of its own parts ranks below every one of its component rules. Selectors inside it start
  with `&` (`& > *`): without it, CSS Nesting reads `.a>*` there as `.a .a>*`.
- Any other nested name is a build error: another name, a dotted name or a name list, an anonymous `@layer { … }`, a
  `@layer` inside `reset`, and a `@layer a, b;` statement inside a style. The message says that nested layers rank
  below the component rules and names the two ways out: rename the layer `reset` if it normalizes the library's own
  parts, or keep the 1.x `layer` option for free names.
- Without `cascade` or `layer`, `@layer reset` in a style is a top-level layer of the page, as in 1.7.

### Names after `components`, and CSS a library writes into its own layer

- Names after `components` hold a library's own utilities and rules that must beat every component rule whatever its
  specificity. Application code never goes there. A library declares such a name now,
  `["tokens", "themes", "components", "utilities"]`, and fills it with CSS it writes or generates, in dotted names
  (`@layer acme.utilities { … }`). Utilities that used `!important` can drop it there.
- What needs no tier above `components`: palette values on the same element, which components read with defaults
  and never declare; theme-keyed rules, which stay in `components`, keyed under the theme's selector; contextual rules
  for nested components, which stay in `components`, keyed under the parent part's selector, and prefer a custom
  property that the parent sets and the nested component reads; application overrides, which go in the application's
  layers or unlayered CSS, or in a downstream kit's own layer after the base kit; and page rules on a host or on
  `::part()`, which beat shadow rules whatever the layers. Only a contextual rule that must beat a nested component's
  rules whatever their specificity needs the later tier, and in this version the library writes it by hand.
- One rule covers all CSS that a library writes into its own layer outside dx-styles: a utilities file, a hand-written
  `layers.css`, a run-time `<style>`, a sibling package, a framework's scoped style blocks, and the rules that a style
  cannot carry in every build: `@position-try`, `@font-face`, `@property`, `@counter-style`, `@page`,
  `@font-feature-values` and `@font-palette-values`, inside the library's layer, and `@keyframes` at the top level.
  Such CSS opens with the statement the library's build writes: the layers of its published `"dx-styles".layers` list
  before its own layer (see "A kit built on another kit"), then its own sublayers. A library with no base writes its
  own sublayers only, `@layer acme.tokens, acme.themes, acme.components, acme.utilities;`. A kit built on acme writes
  `@layer acme, northwind.tokens, northwind.themes, northwind.components, northwind.utilities;`, and a kit two levels
  down `@layer acme, northwind, contoso.tokens, …;`. CSS that loads before any dx-styles module would otherwise
  declare `acme.utilities` first, below `acme.tokens`, and a downstream's file parsed before any CSS of its base would
  declare the downstream's layer first, so that every downstream rule loses to the base. A `layers.css` that also
  gives applications the top-level order puts that line first. The library ships such a file as an export listed in
  `sideEffects`.
- A library generates every hand-written statement from the constant that feeds `cascade.sublayers`, with its chain,
  or from the manifest's `cascade` entry together with the package's published `"dx-styles".layers` field (the
  manifest carries no chain). When it adds a sublayer, it updates every hand-written file of every package in the
  family in the same release: a stale statement loaded first places the new name after the last name it declares,
  above `components` and `utilities`, with no error.
- A library's base styles take one of four forms: `& :where(<element>)` rules inside `@layer reset` (recommended),
  which style every matching descendant of the library's part, children that the application renders into it
  included, on every property that the application does not set in a layer after the library's or unlayered, and
  leave application elements outside the library's parts alone; element rules as keys of a `":global()"` block
  inside `@layer reset`, which style every matching element of the page and need stylis; a hand-written file in a declared sublayer before
  `themes` (`acme.base`) that opens with the statement its build writes, which is also how a library layers its own
  unlayered global file; or an opt-in file that applications import into their own reset layer
  (`@import "acme/baseline.css" layer(reset);`).
- Applications override a library from their own layers or from unlayered CSS, never from inside the library's layer:
  a sublayer added later would change the priority of rules written there, and layer names belong to the library's
  build. Themes that an application writes go in a layer after the library's, or unlayered, never into
  `acme.themes`, where they would compete with the library's own themes by order.

### The order statement

Every CSS module that dx-styles emits with `cascade` carries the sublayer statement before its first layered rule:

```css
@layer acme.tokens, acme.themes, acme.contrast, acme.components;
```

With a dotted layer the statement names the same sublayers in full, such as `vendor.acme.themes`. With `after` it
starts with every library layer below the kit, base first (see "A kit built on another kit").

dx-styles writes it twice:

- In front of the text of every layered rule, directly before its layer block, so that stylis moves it to the top
  level in front of the rule. This copy keeps the order whatever order WyW gives the rules.
- As one rule of its own, printed verbatim. Every dx-styles call that emits CSS, `keyframes()` included, puts this
  rule first, so it opens the module's CSS.

With `preprocessor: "none"` dx-styles writes only the second copy, since a statement left inside a style rule stops a
Lightning CSS build. The order then also relies on WyW keeping that rule first, which WyW does today but does not
promise; tests pin it. WyW then emits each layer nested in its style rule, which needs CSS nesting in the browser or a
minifier that lowers it, and `:global()` rules reach the browser unchanged and are dropped.

The processor knows the preprocessor only from `preprocessor`. With `"none"` it refuses the keys that a style rule
cannot hold: an at-rule key in a style, at any depth, is a build error unless it is `@media`, `@supports`,
`@container`, `@layer` or `@starting-style`. These five may be nested in a style rule and mean the same there as in
stylis's output. `@scope (<root>)` is allowed nested, but there it styles the `<root>` elements inside the styled
element, the reverse of stylis's output, so it is refused too. The message, one per key:

`dx-styles: <place> uses "<key>". With cascade.preprocessor "none" the rule stays inside the style rule, where CSS
does not allow it, and browsers drop it. Build with WyW's stylis preprocessor, or write the rule in a CSS file inside
@layer <components layer> { … }.`

For `@keyframes` the last sentence points to `keyframes()`, or to stylis with the key at the top level of the style;
for `@font-feature-values` and for an at-rule that dx-styles does not know, it names only the CSS file; for `@scope`
the second sentence says what the nested rule styles. `keyframes()` is the way out without stylis: it prints the
keyframes rule at the top level. A later minor may hoist these keys instead, which relaxes the error; a hoisted
`@keyframes` first needs a name local to its style, as stylis gives it. With stylis, the two keys of "At-rule keys
that stylis breaks" still fail.

Minifiers that understand layers merge the copies. Each module's CSS is self-contained, with the statement first, and
class names, custom property names and the statement do not depend on how the CSS is delivered.

### One layer per build

Every style rule that a dx-styles build emits sits in `cascade.layer`; keyframes stay outside layers. Against each
application layer the library's rules therefore all lose or all win, and unlayered application CSS always wins. A
library that needs some rules to beat an application's utilities has these routes:

- **Animations.** An enter or leave animation beats normal declarations of any application layer and unlayered ones,
  and loses to `!important` ones, such as Tailwind's `!` modifier. With `animation-fill-mode: both` or `forwards`, a
  finished animation keeps its end value above the application's utility for as long as the state attribute stays:
  use `backwards` or no fill, or remove the state attribute when the animation ends. Under `prefers-reduced-motion`, a
  library that sets `animation: none` drops the state, and the utility wins; a near-zero duration with a fill holds
  the end value, and the common application reset `*{animation-duration:.01ms!important}` does the same. The library
  chooses between the two.
- **A trailing layer.** A hand-written stylesheet in a top-level layer of the library's own, such as `acme-final`,
  which the application places after its utilities:
  `@layer properties, theme, base, acme, components, utilities, acme-final;`. A trailing layer that the application's
  statement does not name is appended after every name it does name, provided the statement is parsed before any of
  the library's CSS: the statement is the first rule of the first stylesheet the application loads ("Where the
  statement goes", below). Next.js App Router (Turbopack and webpack, with the library imported from server or client
  components), React Router framework mode, SvelteKit and Nuxt kept that order on eager, lazy and client-navigated
  routes, in development and production. A statement that leaves the trailing layer out ran in Next.js 16.5.1
  (Turbopack dev and build, webpack build) and React Router 8.5.4 (dev and build), and the trailing layer ranked last
  in every read. When a module that uses the library is imported above the statement's file, some hosts parse the
  library's CSS first: Turbopack in `next dev` and `next build`, webpack in both when the library's CSS is imported
  through server components only, React Router and SvelteKit in development after hydration, the SvelteKit build, and
  a React Router build in which only the root imports the library. Then the application's layers beat the library's
  layers, and its trailing layer loses to them, with no error. The diagnostics report it when they are called for the
  trailing layer, with `utilities` as the layer it must follow; that call covers only application layers. A base
  library that keeps the utilities its props apply above the libraries built on it uses such a layer; a base with a
  trailing layer and a library built on it need the statement `@layer acme, northwind, acme-final;` even in an
  application without layers of its own.
- **Hand-written layers before and between.** A library may also keep CSS it writes in top-level layers of its own
  before or between the application's layers, not only after the build's layer. The application's statement names
  every such layer and is parsed before any of the library's CSS, and each such layer gets its own call of the
  diagnostics. The build's own output still sits only in `cascade.layer`.
- **A layered `!important`**, as a last resort. It beats unlayered normal and important declarations, important
  utilities in later application layers and normal inline styles. Only an `!important` in an application layer
  declared before the library's, or an inline `!important`, beats it. For a kit built on another kit, the base's
  layer is such an earlier layer: a base's `!important` is final for its downstreams.
- **A second build.** A second dx-styles build with `cascade: { layer: "acme.utilities" }` is a route only when each
  module is compiled by exactly one of the two configurations and both agree on every option that shapes a name
  (`displayName`, `classNameSlug`, `minifyClassNames`); a `displayName` mismatch breaks a hashed keyframes name with
  no error. Its rules land in `acme.utilities.components`. The docs give only the form that the tests show holds.
  The form tested: every module of the second build, not only its entry, imports the library's hand-written statement
  file before its own CSS, as a side-effect import listed in `sideEffects`, so the second build's layer is never
  declared before the main sublayers. An entry import alone is not enough for a library that ships one file per
  module: a second-build module that an application loads first puts `acme.utilities` below the main sublayers, with
  no error. A second build whose `after` names the main build's sublayers is a build error, since those sublayers are
  the package's own names, which no dependency publishes. The package's published field (below) does not fail the
  second build. If no form holds, the docs say that utilities are written by hand in this version. With a
  hand-written fixture whose entry imports the main CSS first, Next.js 16.5.1 (libraries imported from server or
  client components), React Router 7.18.7 and 8.5.4, SvelteKit 3.5.2 and Nuxt 4.7.1 kept that declaration order in
  every mode. A minifier may move the second build's block up to an earlier declaration of the same name in the
  application's statement, which does not change the order. A second build may also emit a trailing top-level layer.

### A kit built on another kit

A kit built on another kit has its own layer after its base's: a top-level layer, which its build's `after` or the
application's statement places there, or a layer inside an outer layer that it shares with its base, which `after`
places there. It ranks above every sublayer of its base, names after `components` included, for normal declarations;
a base's `!important` beats them (below). It never writes into the base's layer.

Important declarations rank the other way. A base's `!important`, in a component rule or in a theme value, beats every
declaration of the kits built on it on the elements its selector matches, their own `!important` and higher
specificity included, whenever the base's layer ranks first. A base's animation with a `forwards` or `both` fill holds
its end value over a downstream's normal declarations, until the downstream overrides `animation` itself or declares
the property `!important`.

```ts
cascade: { layer: "contoso", after: ["northwind"] } // contoso is built on northwind, which is built on acme
```

```json
{ "name": "@northwind/ui", "dx-styles": { "layers": ["acme", "northwind"] } }
```

- `after` lists the layers of the dx-styles kits that this build is built on, never application layers. Each entry
  equals a layer that a package in this package's `dependencies` or `peerDependencies` publishes in its
  `package.json`, as `"dx-styles": { "layers": string[] }`: the layers that package's CSS declares, base first, each a
  full `cascade.layer` name with its dots, ending with its own.
- The build writes every library layer below this kit in front of every module's statement, base first, from those
  lists: contoso above emits `@layer acme, northwind, contoso.tokens, contoso.themes, contoso.components;`. Listing the
  whole chain (`["acme", "northwind"]`) gives the same statement while each base's published field is current, and
  picks up a base's newer chain from that base's own field when a kit between has a stale field. Every kit of the
  chain then keeps its order whatever order the bundle loads them in, also without an application statement, when
  every kit of the chain builds with `after` and its bases' fields are current. Bases that do not build on each other
  keep the order in which they are listed; on the page, such kits rank in the order the page first loads them.
- A kit may list a base inside its own outer layer: `cascade: { layer: "vendor.northwind", after: ["vendor.acme"] }`
  emits `@layer vendor.acme, vendor.northwind.tokens, vendor.northwind.themes, vendor.northwind.components;`.
- `after` does not order the kits against the application's layers and does not place a trailing layer; those still
  need the application's statement, naming every kit.
- **The published field.** A kit with `cascade` may write `"dx-styles": { "layers": [...] }`. When the field is
  present, the build checks that it equals what the build declares: the merged chain, then the build's full
  `cascade.layer`. A build whose `cascade.layer` lies inside the last entry of its package's field (a second build in
  `acme.utilities`) is checked against that entry's chain, not against its own layer: the field must equal the
  build's merged chain, then that entry. A kit that no one builds on needs no field. Every 2.x reader follows three
  rules:
  1. `"dx-styles"` is an object. Every 2.x reader ignores the keys it does not know. A minor adds there only data that
     an older reader may skip; data that a reader must act on never goes there within 2.x.
  2. `layers` keeps its meaning for all of 2.x: the layers the kit's CSS declares, base first, ending with the kit's
     own. It is never reinterpreted.
  3. Malformed means a `"dx-styles"` that is not an object, a `layers` that is present but not a non-empty list of CSS
     layer names (CSS identifiers joined by dots, none a CSS-wide keyword), or a `layers` that lists a name twice. Each
     is a build error (below). A `"dx-styles"` object without `layers` publishes no layers: an `after` entry that needs
     it gets the error for a name that no dependency publishes.

  So a later minor can add a key to the object without forcing a change on any kit; a strict reader would turn every
  new key into one.
- **How the build reads it.** The build finds the package and its dependencies by one walk rule, which the default
  salt of hashed names shares (see the record on parts and states): the nearest `package.json` above the compiled file
  that has a `name`, passing one without a name that declares no dependencies and stopping, with no package, at one
  without a name that declares some, at a `node_modules` folder and at the file system root. For each dependency and
  peer dependency it reads `node_modules/<name>/package.json` upward from the package root, or Yarn PnP's record of the
  package's dependencies, never through the package's `exports`, which may hide `package.json`. It resolves each
  package once and caches the result.
- **How the build merges the lists.** From each published list, the build takes only that every name before the
  publishing kit's own layer ranks below it, and it merges each base's own published list the same way, finding the
  base's own bases among its dependencies and peer dependencies, from the base's own folder. A cycle among those
  relations is a build error. Bases that do not build on each other are never a contradiction.
- **Build errors**, each with a message that names the fix: a name that no dependency publishes (the message lists
  what each dependency publishes, and says that the application orders its own layers in its statement); this build's
  own layer; a dotted prefix of it or a name inside it; a sublayer of a published layer, such as `acme.components`,
  which would declare that sublayer before the base's own statement does and change the base's role order; a name
  that is not a CSS layer name, or one listed twice; a dependency's `"dx-styles"` field that is not an object, whose
  `layers` is not a non-empty list of CSS layer names, or whose `layers` lists a name twice, each with its own message
  that names the package; a cycle among the published relations; a published chain that holds this build's own
  layer; a compiled file that belongs to no package by the walk rule while `after` has entries, whose message names
  where the walk stopped (a nearest `package.json` that declares dependencies but no `name`, no `package.json` with a
  `name` in the file's folder or above, a folder that the walk reached first, or a file name that is not a path); and
  this package's own field when it differs from what the build declares (for a build inside the field's last entry,
  the message names the `after` to write). For a dependency that publishes no field, the message adds that a library
  built with dx-styles 1.x or another tool publishes none: a library whose CSS is in a layer (the 1.x `layer` option)
  is ordered by the application's statement; over an unlayered library, every rule of this build loses, so this build
  stays unlayered until that library's CSS is in a layer. When the kit that publishes the name is only a
  devDependency of this package, the message says so and asks to list it in `peerDependencies`. A base that moves its
  CSS into a layer says so in its changelog.
- So `after` names only layers that a dependency publishes. A kit placed inside an application's layer
  (`layer: "components.acme"`, inside Tailwind's `components`) writes that layer's name into its own CSS and into its
  downstreams' statements, so only the application's statement, parsed first, orders that page. A kit that lists a
  deeper base alone (`["acme"]` while built on northwind) is accepted and leaves northwind out; the guide says to list
  the kits a kit is built on.
- A downstream's `components.reset` ranks above every rule of its bases, as all its layers do. Its element resets
  therefore restyle base components inside its parts, and its `:global()` resets restyle every base element on the
  page. A downstream normalizes only elements it renders itself, with rules on `&` inside `@layer reset` in its own
  parts' styles, or it ships its base styles in the fourth form: an opt-in file that applications import into a reset
  layer declared before the base (`@import "northwind/baseline.css" layer(reset);`).
- A downstream kit sets `after` to the layers of the kits it is built on and lists them in `peerDependencies`.
  Renaming a kit's layer, or building it on another kit, is a breaking change for the kits built on it: their CSS,
  built earlier, does not declare the new layer, and until they rebuild, that layer ranks above them when they load
  first.

### The application's layers

dx-styles never writes the application's layer names into a library's CSS. Applications write one statement, as the
first rule of the first stylesheet they load:

| Setup | Statement |
| --- | --- |
| No layers of its own | none while no library on the page has a trailing layer and every kit built on another builds with `after`: unlayered application rules always win over the library; only element resets move into a layer (the diagnostics warn). A library with a trailing layer needs `@layer acme, acme-final;` (with a downstream, the row "A base with a trailing layer, and a kit built on it"). A downstream built without `after` needs `@layer acme, northwind;`: a bundle that imports each module's own CSS first declares the downstream's layer before its base's, and every downstream override loses |
| Tailwind CSS v4 | `@layer properties, theme, base, acme, components, utilities;`, above `@import "tailwindcss"` in the Tailwind entry file (a separate reset goes into `base` or a layer before it) |
| Tailwind CSS v4, a library inside its `components` (`layer: "components.acme"`) | none when Tailwind's CSS is parsed first (Tailwind's own file declares these layers); otherwise this statement, first: `@layer properties, theme, base, components, utilities;`. This placement writes the application's layer name into the library's CSS and its downstreams' statements |
| A library with a trailing layer (`acme-final`) | `@layer properties, theme, base, acme, components, utilities, acme-final;` |
| A base with a trailing layer, and a kit built on it | `@layer acme, northwind, acme-final;`, even without application layers; the downstream's `layers.css` adds the trailing layer after its chain |
| A reset and its own CSS in layers | `@layer reset, acme, app;` with `@import "./reset.css" layer(reset);` |
| Another library's CSS that must not beat this one | `@layer other-library, acme, app;` with the other library's CSS imported `layer(other-library)` |
| Several libraries built with dx-styles | their layers in the order the application wants, before its own: `@layer reset, acme, globex, app;`. Kits built on others (`contoso` on `northwind` on `acme`) that build with `after` need no statement for the order between them; an application with layers of its own names every one of them, bases included, base first: `@layer reset, acme, northwind, contoso, app;`. A statement that names only the kit it imports (`@layer reset, contoso, app;`) puts the bases above it and above `app` |

With kits built on others, a statement parsed first that names only the kit the application imports puts its bases
above that kit and above `app` in every load order, and no kit's list can repair it. The downstream's published list
(`["acme", "northwind", "contoso"]`) is the chain to write, and its `layers.css` is `@layer acme, northwind, contoso;`.
Kits that do not build on each other, such as two kits on one base, rank in the order the page first loads them,
unless the statement names them.

A library inside an outer layer is placed through that layer: with `vendor.acme`, the statement names `vendor` where
the table names `acme`. Layers that the application places around the libraries are top-level names:
`@layer app.base, acme, app.overrides;` puts both application layers below `acme`, at the place where `app` is first
named.

**Where the statement goes.** The statement is the first rule of the first stylesheet the application loads: a CSS
file that it imports first in its root layout or root route, or the first entry of a host's configured stylesheets
(`angular.json` `styles`, Nuxt's `css`). With Tailwind CSS v4 that file is the Tailwind entry file, and the statement
goes above `@import "tailwindcss"`. When a module that uses a library is imported above that file, some hosts parse
the library's CSS first: Next.js with Turbopack, Next.js with webpack when the library's CSS is imported through server
components only, React Router and SvelteKit in development after hydration, the SvelteKit build, and a React Router
build whose root alone imports the library. Then the application's layers beat that library's layers, and a trailing
layer of that library loses to them, with no error.

| Host | Place | Checked |
| --- | --- | --- |
| Vite application | first import of the entry module (`src/main.ts`) | one Vite 8.1.6 build |
| Angular CLI application | first entry of `styles` in `angular.json`, a file that holds only the statement | Angular CLI 22.3.1 with server rendering, prerendering and `ng serve`: the styles bundle follows the order of `styles`, Beasties' inlined critical CSS keeps every statement, and component styles come after the global styles in the server HTML and in the browser. Listed after a library's CSS, the statement loses: the reset layer beat the library on every button read in a production server-rendered build |
| Next.js App Router | first import of `app/layout.tsx` | Next.js 16.5.1, with libraries imported from server or client components: the statement stayed first in `next dev` and `next build`, Turbopack and webpack, on eager, lazy (`next/dynamic`, `await import()`) and navigated routes. It also stayed first with `experimental.cssChunking` `"strict"` (webpack), with `"graph"` (a Turbopack build) and with `inlineCss`. A module that uses a library, imported above that file, puts the library first under Turbopack. Under webpack it does so when the library's CSS is imported through server components only; webpack kept the layout's CSS first when a `"use client"` module sat before the library's CSS import. `"strict"` is webpack-only: under Turbopack, `next dev` exits with an error and `next build` fails |
| React Router framework mode | first import of `app/root.tsx`; the libraries in Vite's `ssr.noExternal` | React Router 8.5.4 and 7.18.7: dev follows module order after hydration (its first paint is right); the build follows it when only the root uses the library |
| SvelteKit | first import of `src/routes/+layout.svelte`; the libraries in `ssr.noExternal` | SvelteKit 3.5.2: dev after hydration and the build follow import order |
| Nuxt | first entry of `css` in `nuxt.config`; the libraries in `vite.ssr.noExternal` (by reading; not confirmed in a Nuxt run) | Nuxt 4.7.1: the `css` option stays first in dev and build; in dev, a route that does not load a library's JavaScript keeps that library's server-rendered links ahead of the application's CSS |
| Tailwind CSS v4, in any host above | the first rule of the Tailwind entry file, above `@import "tailwindcss"`: `@layer properties, theme, base, acme, components, utilities;`; the entry file is the first import above | Tailwind 4.3.5 (`@tailwindcss/postcss`, `@tailwindcss/turbopack`, `@tailwindcss/vite`) writes `@layer properties;` above the statement when a utility in use needs one of its registered properties. It writes its own `@layer theme, base, components, utilities;` where the import was. Neither changes the order the statement sets (Next.js 16.5.1 with Turbopack and webpack, and React Router 8.5.4, dev and build). Written below the import, the statement comes after Tailwind's, and every library layer beats Tailwind's utilities (Next.js Turbopack dev, React Router 8.5.4 dev) |

The docs promise no bundler's tolerance of a wrong import order. Turbopack and the Vite hosts follow import order;
webpack follows it too for a library's CSS that the root layout reaches through server components only, and keeps the
layout's CSS first when a `"use client"` module sits between the layout and the library's CSS import, a client header
or a library component module with the directive. Nuxt's `css` option keeps the application first. With kits built on
others, the statement names every kit of a chain, bases included, and Vite's server-rendering hosts list every kit of
the chain in `ssr.noExternal`.

Naming the library's layer: name it after the library or its package scope, so the layer says whose CSS it is (`acme`,
`acme-ui`); avoid the top-level words of applications' usual layers (Tailwind's `properties`, `theme`, `base`,
`components` and `utilities`, and the common `reset` and `app`) as the library's own top-level name, while placing a
library inside Tailwind's `components` on purpose is the separate row of the table above; use dots to sit inside a
vendor layer of the application (`vendor.acme`). The layer name need not equal the library's class or custom property
prefix. An extra sublayer should not read like a role: a sublayer named `theme` next to the role `themes` misleads
readers, since some libraries use that word for overrides that rank above their components.

A library may also publish its statement as a CSS file written by hand (for example `acme/layers.css`), for
applications to import first. dx-styles does not generate it, and the docs prefer the statement written by the
application, which knows its own layers.

The diagnostics (see the record on the manifest and diagnostics) take the library's layer and the application layers
it belongs after and before when they are called. They report a library layer that sits outside them, with the
statement to add, and ship in the same release as the `cascade` option. For a dotted layer they check where its outer
layer sits. A downstream kit's call takes the application layers its base documents and every layer of its published
list but its own as the layers it follows, and its bases' trailing layers as layers it precedes. On a Tailwind CSS v4
page the first layer declaration may be Tailwind's `properties`; the diagnostics replay the order and do not read the
statement as one rule. Layer order is per tree: each module carries the statement, so a stylesheet adopted into a
shadow root gets the same order there, and the diagnostics take a shadow root as their root.

### Scope: the builds dx-styles runs in

dx-styles runs in the builds that WyW integrates with (Vite, Rollup, esbuild, webpack, Next.js, the CLI). dx-styles'
CI runs Vite, Next.js (webpack and Turbopack) and the CLI; the other integrations run the same transform and are not
tested; only the Vite integration and the CLI write the manifest's metadata. A library transforms every module that
calls dx-styles in its own build; its component files may be published as source. Frameworks whose own compiler owns
TypeScript, such as the Angular CLI and ng-packagr, offer no hook for WyW: a kit built for them keeps its styles in a
package built by WyW, and its applications consume the CSS and the published values. An Angular CLI application that
authors styles or themes builds with Analog (`@wyw-in-js/vite`), or keeps them in a package of its workspace built by
WyW's Vite integration; that package has its own `cascade.layer` after the kit's, or none, and its CSS is listed in
`angular.json` `styles` after the kit's CSS. An Angular application that copies a kit's styled source builds with
Analog. Kits that publish components for the application's compiler (svelte-package, Solid's `solid` export
condition) run WyW's CLI over the style modules that their build emits as JavaScript. A kit that ships packages for
several frameworks, or whose packager runs no WyW, may keep its style modules in one framework-free package built by
WyW's Vite integration, which its framework packages import; no style module is compiled by two different builds.

Such a styling package's JavaScript imports no CSS: CSS that a package's JavaScript imports never reaches an Angular
CLI page, eager or lazy, and nothing reports it. It ships one joined stylesheet, which Angular CLI applications list
in `angular.json` `styles`, and the per-module CSS files of a second Vite build, which framework packages for hosts
that follow import order import from their component modules. Every build of one kit reads one WyW options file, so
all builds give equal names. A styling package built this way, listed in `angular.json` `styles` after the
application's statement file, and per-component CSS through `styleUrl` under ViewEncapsulation.None, rendered styled
with conditions in an Angular CLI 22.3 application (on dx-styles 1.7.1 output with this layer shape written by a build
step); the tests re-run both on this version's output.

A kit that publishes through svelte-package, or another tool that emits JavaScript without bundling it, runs WyW's CLI
over the emitted `.js` style modules, with `--source-root`, `--insert-css-requires` and `--out-dir` on the output
folder and `-t -m esnext --output-metadata`, never over `.ts` sources. Until WyW's CLI rewrites modules that emit no
CSS, every dx-styles call sits in a `.ts` style module that also emits CSS. A call in a `.svelte` file, or in a style
module that emits no CSS, stays a run-time call: the page renders unstyled, or with custom property names that differ
from the CSS, and nothing reports it. A `defineParts`, `extendParts` or `composeParts` call left in a kit's JavaScript
keeps its run-time values, but applications whose WyW reads it must evaluate the module, and under
`eval.strategy: "static"` they fail. An application that runs `@wyw-in-js/vite` with its defaults does not repair a
published style module that emits no CSS: its own CSS takes the name that WyW's evaluation gives, while the page runs
the call. Once dx-styles' development warning for run-time calls ships, it reports such a call in development, in the
browser console; in production nothing reports it.

### Build errors

- Setting both `layer` and `cascade`.
- `cascade` with `output: "atomic"`: an atom's name carries no layer, so a layered build and an unlayered build would
  share atoms.
- A layer or sublayer name that breaks the rules above; a `sublayers` list without the three role names in their
  order; `sublayers: []`.
- A `sublayer` option outside its call's range, or without `cascade`.
- A nested layer in a style other than `@layer reset { … }`.
- The errors of `after` and the published field listed in "A kit built on another kit".
- With `preprocessor: "none"`, an at-rule key in a style other than `@media`, `@supports`, `@container`, `@layer` and
  `@starting-style`.
- With stylis, a `@keyframes` key whose name is not `:global(…)` inside a nested key of a style, and any
  `@font-feature-values` key.
- With stylis, a style key that WyW's `:global()` handling breaks, as "At-rule keys that stylis breaks" lists, with one
  of that section's two messages.
- An unknown key in `cascade`. For `anchors` and `placement`, the message points to the diagnostics and to the
  statement that applications write.

## Alternatives

- **Name the application's layers in every module.** No setup when the library's CSS loads first and the application
  has only Tailwind's layers. But a layer the statement does not name (a reset in `layer(reset)`, a second library) is
  then appended after `utilities` and wins over the application's own utilities, the list goes stale with each new
  Tailwind layer (`properties` came in 4.1.2), and when Tailwind loads first the statement does nothing. Libraries
  that place themselves among an application's layers do it only from the application's configuration.
- **The application's layers in the build option.** When the library's CSS does not name them, nothing in the build
  reads them, and dx-styles emits CSS per module, with no step that could write a separate statement file. The
  diagnostics take them when called, and the statement file is written by hand.
- **Sublayers chosen freely by each library, routed by position.** Each library's layers would read differently, and
  a library that inserts a name would move its calls to another sublayer. Fixed roles routed by name keep both stable.
- **Global themes kept below `themes` whatever their selector.** A theme keyed by an attribute or a media condition,
  such as a high-contrast theme, could then never beat a theme class on the same element, and an attribute theme
  would lose to the defaults when its module loads first.
- **Free nested layer names under `cascade`.** Two sibling names are ordered by the first stylesheet that names them,
  which load order decides. Restricting free names later would break code, while relaxing the error does not. Nested
  names written as dotted names into the top-level statement are reordered by Lightning CSS.
- **A fixed `utilities` or `base` role.** Kits disagree on the number and the meaning of such tiers; a library
  declares the names it needs.
- **Several top-level layers per library**, by default or as a build option. It allows interleaving, but applications
  must keep longer statements in order, the names clash with Tailwind's, and every name lands before Tailwind's when
  the library's CSS loads first. Astryx ships three top-level layers, one of them named `reset`, with a README warning
  about where the statement goes; StyleX's `useLayers` names the application's layers, which works because StyleX
  compiles in the application. A kit that documents interleaving points is served by hand-written layers around one
  build.
- **A WyW rule kind for prelude text.** Cleaner than two copies of one statement, but every user's build would depend
  on a new WyW release, which dx-styles cannot require: the bundler integration pins the transform. It remains a
  follow-up that would replace the verbatim rule.
- **`cascade` only with stylis.** Smaller, but it strands users of `preprocessor: "none"` who move from `layer`. The
  verbatim rule alone for every build would instead make stylis builds rely on WyW's rule order.
- **Hoisting the at-rule keys that a style rule cannot hold, without stylis, in this version.** The error is the
  smaller frozen surface, a hoist can relax it later, and a hoisted `@keyframes` first needs a name local to its style:
  with stylis, a keyframes rule used from another style does not run, and hoisted it would.
- **A nested `@scope` key without stylis**, which CSS allows. It means the reverse of stylis's output, and Lightning
  CSS at Vite 8's default target drops the style's selector, so the rule matches every scope root on the page.
- **Leaving refused at-rule keys to the minifier.** Vite 8's default build stops with a message that names neither the
  style nor the fix, and esbuild and builds without a CSS minifier pass silently.
- **Refusing only the blocks of `@font-feature-values` that stylis drops.** Refusing every such key is the smaller
  surface, though stylis keeps a rule whose blocks are only `@ornaments`, `@annotation`, `@character-variant` or
  `@historical-forms`.
- **Refusing `@scope` under stylis.** Its meaning under stylis is the same across tools, so it is documented.
- **Moving a `@keyframes` key in a selector key out of the layer in this version.** The errors are the smaller frozen
  surface, and moving it later relaxes an error.
- **Applications that compile a kit from `node_modules` with their own `cascade`.** It would hand a kit's layer name
  to each application, while layer names belong to the library's build.
- **A later version for `after`.** Hosts can put a kit's CSS first, and `after` is the one fix of the order between
  kits that does not depend on load order.
- **Top-level names only in `after`.** A base and a downstream inside one outer layer (`vendor.acme` and
  `vendor.northwind`), or two kits inside Tailwind's `components`, could not be ordered, though `cascade.layer` may be
  dotted.
- **Publishing only the first segment of `cascade.layer`, and refusing dotted `after` entries.** A kit inside an outer
  layer could not list its base, two kits in one outer layer would be a build error, and the refused statement keeps
  the base's roles in order. A role sublayer stays an error.
- **An `after` that names only the direct base, with no chain read.** A chain of three kits failed in some parse
  orders, among them a bundle's own order, while a statement that holds every library layer below the kit held in all
  of them.
- **Reading a kit's chain from its built CSS, its styling manifest or a JavaScript export.** 1.x emits no statement,
  and the build would have to find and parse the base's CSS, whose statement text Lightning CSS rewrites; only Vite
  and CLI builds write the manifest, and publishing it is optional; a kit's modules import CSS, which Node cannot
  load, and a CSS-free export would run the dependency's code in the build.
- **Reading the published field through `exports`.** WyW's `findPackageJSON` returns nothing for a package whose
  `exports` has no `require` or `default` condition for `"."`, or no `"."` entry, which some ESM-only kits are.
- **An error for contradicting published orders of independent bases.** It rejects a legitimate kit built on two kits
  that list the same independent bases in different orders.
- **One layer, as in 1.7.** Keeps themes and components competing by specificity, and the order of layers still
  depends on load order.
- **Unlayered rules with zero specificity through `:where()`.** Every unlayered application rule wins, resets
  included, and Tailwind CSS v4 utilities, which are layered, lose to the library.

## Evidence

Every case below becomes a test in the repository: browser tests under `test/browser/`, run in Chromium, Firefox and
WebKit; unit tests of the WyW pipeline; and the builds of fixture libraries and applications. The Test column names
the test that shows a row, or says that the implementing pull request adds it. The browser results without a test in
the repository so far come from Chromium only: the rows of the theme ranges, the nested `reset` layer, the names
after `components` and the one layer per build say that browser tests in Chromium, Firefox and WebKit are to come,
and every other such row says "checked in Chromium only". The record is not accepted before the tests pass in all
three engines.

| Case | Result | Test |
| --- | --- | --- |
| Application `@layer reset, base, components, utilities` alone | utilities win over the reset | `test/browser/layer-order.test.ts` |
| The same after library CSS whose statement names `theme, base, acme, components, utilities` | the reset is appended last and wins over the application's utilities | `test/browser/layer-order.test.ts`, `test/browser/library-layers.test.ts` |
| Two libraries whose statements name the application's layers, then Tailwind-like CSS | the second library is appended after `utilities` | `test/browser/layer-order.test.ts`, `test/browser/library-layers.test.ts` |
| Tailwind-like CSS first, then the library | the library is appended after `utilities` | `test/browser/layer-order.test.ts`, `test/browser/library-layers.test.ts` |
| A statement inside a style rule | browsers ignore it (WPT `css/css-nesting/nesting-layer.html` passes in all three engines); a Vite 8 build minified by Lightning CSS fails on it | `test/browser/nested-layer-statement.test.ts` for the browsers; to come: the implementing pull request adds the Vite 8 build |
| Statement written in front of every layered rule, stylis 4.2, 4.3 and 4.4 | the statement precedes every layered rule | to come: the implementing pull request adds it |
| Verbatim statement rule, `preprocessor: "none"` | printed before the first layered rule; the order holds | to come: the implementing pull request adds it |
| Library built with Vite, `@wyw-in-js/vite` and Lightning CSS, one CSS file per module | every file declares the sublayers in order before its first layered rule | to come: the implementing pull request adds it |
| Application statement that names `acme`, then a nested-syntax block for `acme.components`, minified by Lightning CSS 1.33 | `acme.components` ranks below `acme.themes`; with the dotted name the order holds; checked in Chromium only | to come: the implementing pull request adds it |
| Three-segment names (`vendor.acme.components`) after an application statement that names `vendor`, Lightning CSS 1.33 | the order holds; checked in Chromium only | to come: the implementing pull request adds it |
| An attribute-keyed theme in `themes` against the `:root` defaults on `<html>`, in both load orders | the theme wins | to come: browser tests in Chromium, Firefox and WebKit |
| A global theme keyed by an attribute, or by a media condition, in `contrast` against a theme class in `themes` on the same element | the `contrast` theme wins; kept below `themes`, it never wins | to come: browser tests in Chromium, Firefox and WebKit |
| Two nested layer names of one parent in two stylesheets, under the 1.x option, seven load orders | the declared order is lost in four of them, with or without a minifier; checked in Chromium only | to come: the implementing pull request adds it |
| The order of nested names declared as dotted names in the top-level statement, or in a nested statement inside the parent's block | the dotted form loses its order under Lightning CSS 1.33 and holds under esbuild 0.28; the nested form holds under both; checked in Chromium only | to come: the implementing pull request adds it |
| A utilities file in `acme.utilities` loaded before any module | without the full statement `acme.utilities` ranks below `acme.tokens`; with it, last | to come: browser tests in Chromium, Firefox and WebKit |
| A hand-written file with a stale statement, which lacks a sublayer added later, loaded first | the new sublayer ranks after the last name the file declares, above `components` and `utilities` | to come: browser tests in Chromium, Firefox and WebKit |
| A downstream's hand-written dotted file parsed before any module of its base | without the chain the downstream ranks below its base; with `@layer acme, northwind.…;` it ranks above; checked in Chromium only | to come: the implementing pull request adds it |
| `@position-try`, `@font-face`, `@property`, `@counter-style`, `@page`, `@font-feature-values` and `@font-palette-values` in a hand-written file inside the library's layer, and `@keyframes` at the top level | kept by every minifier at both targets and in effect where read; for `@page`, `@font-feature-values` and `@font-palette-values` only the rule's presence in the CSSOM was read so far; checked in Chromium only | to come: the implementing pull request adds it |
| Every at-rule key in a style, through the WyW transform with stylis and without it | with stylis each applies, or is one of the two errors, or (`@scope`) styles the style's element inside its root; a `:global(…)` keyframes name runs at any depth; without stylis only `@media`, `@supports`, `@container`, `@layer` and `@starting-style` stay nested and apply; checked in Chromium only | to come: the implementing pull request adds it |
| `:global()` element rules and `& :where(<element>)` rules inside `@layer reset` | the first styles every matching element of the page and beats the application's base layers declared before the library's; the second styles every matching descendant of the library's part, an application child inside it included, on each property the application does not set after the library's layer or unlayered, and leaves application elements outside the part alone; with `preprocessor: "none"` the first is dropped | to come: browser tests in Chromium, Firefox and WebKit |
| A downstream's `& :where(button)` reset, with a base's button inside the downstream's part, in both load orders | the base's button loses the background, padding and border its own rules set; a child combinator in the reset still strips a base button that is a direct child of the part; checked in Chromium only | to come: the implementing pull request adds it |
| A trailing layer that the application's statement does not name | appended after every named layer when the statement is parsed first, also in Next.js and React Router 8 builds; when the library's CSS is parsed first, it loses to the application's layers | to come: browser tests in Chromium, Firefox and WebKit |
| A base with a trailing layer and a kit built on it, the base's CSS parsed first, no statement | the downstream ranks above the trailing layer; `@layer acme, northwind, acme-final;` fixes it; checked in Chromium only | to come: the implementing pull request adds it |
| A second build in `acme.utilities` whose module loads before the main build's | without a guard in every module, `acme.utilities` ranks below the main sublayers; with the main names declared first, it ranks last | to come: browser tests in Chromium, Firefox and WebKit |
| An enter animation against an application utility in a later layer, unlayered, and with `!important` | it beats the first two and loses to the third; a fill holds the end value after the animation | to come: browser tests in Chromium, Firefox and WebKit |
| A layered `!important` against unlayered, later-layer, earlier-layer and inline declarations | it loses only to an earlier layer's `!important` and an inline `!important` | to come: browser tests in Chromium, Firefox and WebKit |
| Hand-written layers of a library before and between application layers, around one build layer | every interleaving point of a five-layer guide holds when the statement is parsed first; one build layer plus one trailing layer loses at least one of three; checked in Chromium only | to come: the implementing pull request adds it |
| The application's statement first: Next.js (Turbopack and webpack, libraries from server and client components), React Router 7 and 8, SvelteKit, Nuxt and the Angular CLI, dev and build, eager, lazy and navigated routes | parsed before any library CSS in every read; a module that uses a library imported above it puts that library's CSS first, as the host table says; checked in Chromium only | to come: the implementing pull request adds it |
| The statement in a Tailwind CSS v4 entry file, above and below `@import "tailwindcss"` | above, Tailwind's own `properties` and statement change nothing; below, every library layer beats Tailwind's utilities; checked in Chromium only | to come: the implementing pull request adds it |
| A library inside Tailwind's `components`, Tailwind's CSS parsed first, no application statement | ordered as the application wants (read in jsdom 31 so far) | to come: the implementing pull request adds it |
| A kit built on another, no application statement | a bundle that imports each module's CSS first declares the downstream's layer first, and its overrides lose; with `after`, the downstream ranks above its base in Next.js and React Router builds, and no correct case changes; checked in Chromium only | to come: the implementing pull request adds it |
| A chain of three kits, and two kits on one base, every parse order | with every library layer below the kit in its statement, every order holds; a list that names only the direct base fails in some orders; checked in Chromium only | to come: the implementing pull request adds it |
| A base inside an outer layer listed in full (`after: ["vendor.acme"]`), both parse orders, also after Lightning CSS 1.33 | the base's roles keep their order, and the downstream ranks above the base; checked in Chromium only | to come: the implementing pull request adds it |
| The `:dir()` rewrite in Vite 8 application and library builds, at the default CSS target and with each fix (a raised `build.cssTarget`, Lightning CSS's `DirSelector` feature excluded, esbuild as the CSS minifier); a kit's prebuilt CSS in a Next.js 16.5.1 build with Turbopack | at the default targets `:dir(rtl)` is rewritten to `:is(:lang(…))`; each fix keeps it | `test/pipeline/rtl-vite.test.ts`, `test/pipeline/next-example.test.ts` |
| A recipe's base, axis and compound-variant rules, through each minifier of the pipeline matrix at both targets | they keep their order | `test/pipeline/matrix.test.ts` |
| Newer CSS (`@starting-style`, anchor positioning, `@position-try`, view-transition rules) and the other at-rule keys of a style, under stylis and without it | to come: the pipeline tests run them before the output format is frozen | to come: the implementing pull request adds it |
| The sublayer order after Lightning CSS 1.32.0 through Vite 8.1.6's `build.cssMinify`, at Vite's default CSS target and at a nesting-capable target | to come: the pipeline tests run it before the output format is frozen | to come: the implementing pull request adds it |
| The sublayer order after Lightning CSS 1.33.0 as a separate step, at both targets | the sublayer order holds in every load order run so far; statements are split around blocks; checked in Chromium only | to come: the implementing pull request adds it |
| The sublayer order after esbuild 0.28 through Vite's `cssMinify: "esbuild"`, at both targets | the sublayer order held in every load order run so far, with esbuild 0.28.1 run as a separate step; checked in Chromium only | to come: the implementing pull request adds it |
| The sublayer order after cssnano 10.1.0 as a separate step, at both targets | to come: the pipeline tests run it before the output format is frozen | to come: the implementing pull request adds it |

Prior art:

- One named layer is what kits that layer their CSS mostly ship: MUI, Ant Design, Mantine, Prime and PrimeNG, React
  Spectrum 2, and Semi as an opt-in (`@layer semi`). Calcite puts its global CSS in an anonymous layer, which an
  application cannot name in its statement. Chakra and Panda use the word `tokens`, and Kendo's layer proposal uses
  `tokens`, `base`, `components` and `utilities`.
- A kit's layer among an application's layers: Prime's `cssLayer` option puts the kit's CSS into one named layer and
  writes the application's order from its configuration; AG Grid's `themeCssLayer` puts its CSS into a layer that the
  application names and orders; Web Awesome ships a `layers.css` with its order. MUI's and Ant Design's Tailwind CSS
  v4 guides, and Material Web's labs stylesheet for Tailwind, place the kit's layer between Tailwind's `base` and
  `components`; Ant Design's docs import a reset into a layer declared before the kit's. `@ariakit/tailwind` advises
  that CSS read before Tailwind's declares Tailwind's order first.
- Tiers above components: Vuetify 4 (`overrides`, `utilities`) and Bootstrap 6 alpha (`helpers`, `utilities`).
  Mantine's `baseline.layer.css` is the opt-in base file. Vuetify 4 keeps its core, overrides, utilities and final
  layers as CSS around the layer of its components.
- Nested names: Panda's plugin builds before 2.1.1 lacked the statement; 2.1.1 restored it as dotted statements, which
  Lightning CSS moved ([chakra-ui/panda issue 3933](https://github.com/chakra-ui/panda/issues/3933)); 2.1.2 made
  them nested. daisyUI 5.5.0 shipped free sibling names whose order the first stylesheet to load decides. Vuetify 4.4.0 orders its nested layers with a nested statement, the
  form a later version of this option would use.
- Builds: Angular kits keep framework-free style packages (PrimeNG, Kendo UI for Angular, Taiga UI); kits that share
  one design language across frameworks keep it in one framework-free package (PrimeUIX's `@primeuix/styles` for
  PrimeNG, PrimeReact and PrimeVue; Skeleton's `skeleton-common` for its Svelte and React packages); Kobalte and Ark
  publish components under the `solid` condition, and kits publish Svelte components with svelte-package; Spartan UI
  copies styled source into Analog projects.

## Consequences

- Library CSS: every module declares the library's sublayers in order before its first layered rule, after every
  library layer below the kit when it is built on another. A minifier may rewrite the statement (Lightning CSS splits
  it around blocks) and keeps the order.
- A theme class beats the defaults on the same element, and a theme class and a component rule no longer compete: the
  component rule wins. Libraries that relied on a theme class overriding a property set by a component move that
  property into a custom property. A theme that must win over another goes in a later sublayer.
- The role names are fixed for this major version, and every library's layers read the same.
- Every style rule of one build sits in one layer: against each application layer a library's rules all lose or all
  win, and unlayered application CSS always wins. Kits that rank styles below themes, or themes above components,
  change their published order when they adopt the roles.
- A style holds `@media`, `@supports`, `@container`, `@layer` and `@starting-style` keys in every build. With stylis it
  may also hold a top-level `@keyframes` key, `@scope`, and `@font-face`, `@property`, `@counter-style`, `@page`,
  `@font-palette-values` and `@position-try` keys, which stylis moves into the layer block; a `@keyframes` key inside a
  nested key, unless its name is `:global(…)`, and any `@font-feature-values` key are build errors, and so is a key
  with `:global(…)` that WyW would compile to the wrong selector or without its condition; such rules go in a
  `":global()"` block. Without stylis every other at-rule key is a build error. Rules that a style cannot carry in
  every build go in a hand-written file inside the library's layer, and `@keyframes` at the top level, or come from
  `keyframes()`.
- Applications that layer their own CSS write one statement as the first rule of the first stylesheet they load. Its
  place matters, and a wrong place fails silently, which the diagnostics report in development.
- A kit built on another kit keeps its order over its base with `after`, without the application's help. A kit meant
  to be extended publishes `"dx-styles": { "layers": [...] }`, and renaming its layer, or building it on another kit,
  is a breaking change for the kits built on it. A base that moves its CSS into a layer says so in its changelog.
- A library or an application whose CSS sits inside an outer layer keeps that place with a dotted `cascade.layer`.
- The layer name, the sublayers, the published values and the manifest come from the library's build; applications
  cannot rename a library's layers.
- A library that moves its CSS from unlayered rules into a layer now loses to every unlayered rule of the
  application, resets included, so its migration guide starts with the diagnostics' report of unlayered resets.
  `!important` inverts in layers: a layered `!important` wins over an unlayered one. dx-styles records every
  `!important` declaration in the manifest, so that a library that moves its CSS into a layer can review each one.
- With Tailwind CSS v4, the application's utilities beat every rule of the library, its state rules included. The
  library's `tokens` sublayer comes after Tailwind's `theme` layer, so a library token named in one of Tailwind's theme
  namespaces shadows Tailwind's value of that name; an application overrides a library token in a layer after the
  library's, or unlayered, never in `@theme`, and its own themes go there too. A library inside Tailwind's
  `components` layer (`layer: "components.acme"`) needs no statement when Tailwind's CSS is parsed first, since
  Tailwind's own file declares these layers; otherwise the application's statement goes first. That placement writes
  the application's layer name into the library's CSS and its downstreams' statements. Readable classes without a
  prefix that equal Tailwind's utilities, such as `container` or `table`, lose to those utilities, so such a library
  offers a build with prefixed names. Between the page and a shadow tree, tree context decides, not layers.
- A library split into several packages keeps one sublayer list per major version, shared by its packages as a
  constant from which every hand-written statement is generated, its chain included, and its hand-written
  `layers.css` holds the full statement. Rules of equal specificity in two of its packages follow load order.
- A build with atomic output emits no layers, as in 1.7; a library that wants layers ships the semantic model.
- Browser support stays as documented for `layer` (Chrome 99, Firefox 97, Safari 15.4). With `preprocessor: "none"`,
  layered rules are nested in style rules and also need CSS nesting (Chrome 112, Firefox 117, Safari 16.5).

## Verification

- Every layered rule of every call kind is preceded by the statement with stylis, and no statement sits inside a style
  rule with `preprocessor: "none"`; the verbatim rule comes before the first layered rule, also in a module that calls
  `keyframes()` first; the routing table, the default list and a list with extra names; `reset` inside `@media`, inside
  `&:hover` and under a dotted layer; keyframes outside; every build error with its message, the name rules and
  `sublayers: []` included; `after` in the statement; the `layer` option reproduces 1.7 output.
- `after`: the resolution and every error with its message, run from a kit whose `node_modules` holds packed kits with
  ESM-only `exports`, under npm and pnpm layouts; two kits that list the same independent bases in different orders,
  with a kit built on both; a kit two levels below a base that changed its chain; the statements of a chain, of two
  kits on one base and of a base inside an outer layer.
- Every at-rule key of a style, through the WyW transform, with stylis and without it, each with its output or its
  error, read in a browser.
- Browser tests in Chromium, Firefox and WebKit: the order holds for any load order of two modules, with stylis and
  with `preprocessor: "none"`; the cases of the Evidence table.
- Fixture libraries and applications built with Vite: one CSS file and one file per module, code-split chunks,
  Lightning CSS, esbuild and cssnano at two targets, each file declaring the order before its first layered rule; the
  nested-syntax case of the Evidence table; a dotted layer under an application statement that names the outer layer;
  kits built on kits (a chain of three, two kits on one base, a base inside an outer layer, a base inside Tailwind's
  `components`), with and without an application statement; a second build in `acme.utilities` loaded first, in a
  package that publishes `["acme"]`; the application's statement in each host of the table.

## Follow-up

- A WyW proposal for a prelude rule kind, which would replace the verbatim rule and its reliance on rule order
  ([wyw-in-js/wyw-in-js issue 550](https://github.com/wyw-in-js/wyw-in-js/issues/550)).
- Declared nested layers in `components` above `reset`. dx-styles does not layer a recipe's parts itself; a ladder
  that puts a recipe's base in a nested layer below its variants stays a later opt-in for libraries.
- Routing styles into names after `components`, and a trailing layer that the build writes.
- Atomic output in layers.
- A `cascade` per path, for applications that compile a kit from its sources next to their own styles.
- An `after` form for a library layer that no dependency publishes (a library not built with dx-styles, or a 1.x
  kit), checked against the dependency list, and a warning when a dependency publishes a chain that holds a listed
  name but is not listed itself.
- A hoist of the at-rule keys that a style rule cannot hold, for builds without stylis, and moving a `@keyframes` key
  in a selector key out of the layer.
- A diagnostics check of a library's own sublayer order, and one check for a group of dependent layers.
- The guide "Cascade layers": the roles, the statement for each setup and where it goes, the routes around one layer,
  kits built on kits and the published field, the at-rule keys a style may hold and the `:global()` keys that stylis
  breaks, and builds without stylis.
