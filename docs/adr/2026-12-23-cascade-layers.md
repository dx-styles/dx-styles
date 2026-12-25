# Cascade layers for libraries

Status: Proposed (2026-12-23).

Amended: 2026-12-23, the diagnostics are built, and so are the options of `createTheme()` and `createGlobalTheme()`.
Amended: 2026-12-23, a side of `$rtl` is allowed in a `:global(<selector>)` key, since it is no nested rule any more.
Amended: 2026-12-23, tests read the hosts in development and in a build: the statement moves into the page's head in
SvelteKit, Nuxt's `noExternal` is confirmed, and the Next.js pages router, Astro and SolidStart have a row.
Amended: 2026-12-24, a module holds the order statement once, and it names the sublayers inside a block of the
library's layer: an application that runs cssnano on each file and joins the files, as Nuxt does, failed on the
statements between the rules.
Amended: 2026-12-24, with the styling manifest, which has no `cascade` entry and no list of `!important` declarations.
Amended: 2026-12-24, corrected after more runs: a library's lower top-level layer needs a place in a statement also in
an application without layers, `after` orders only the layers that builds declare, a statement that SvelteKit's layout
imports can lose in development, and SolidStart needs `noExternal` only for a library without a `solid` condition.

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
- Without stylis, every at-rule other than `@media`, `@supports`, `@container`, `@layer`, `@scope` and `@starting-style`
  is not allowed inside a style rule (CSS Nesting §3.3), and the browser drops it there. No tool repairs them all, and
  Vite 8's default build stops in its minifier on most of them with a message that names neither the style nor the fix.
  A nested `@scope` applies, but means the reverse of stylis's output.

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

`dxStylesProcessors(options)` is new in 2.0. It returns `{ dxStyles: options }` and type-checks the options.
`import "dx-styles"` no longer adds `dxStyles` to the type of WyW's options, so a plain
`processors: { dxStyles: { … } }` still works, but TypeScript no longer checks its options.

- **Roles.** dx-styles fixes three sublayers and their order: `tokens` holds the defaults, `themes` the switchable
  themes, `components` the component styles. Inside `components`, `components.reset` holds the rules a library scopes
  to its own parts. A library cannot rename a role. Its list holds the three role names in this order and may add
  other names anywhere; each name is one CSS identifier, listed once. The example adds `contrast`, a second theme
  axis: a high-contrast theme that must win over the color scheme.
- **The library's layer.** `layer` is the one name applications write in their statement. It may be dotted, such as
  `vendor.acme`: the library's CSS then sits inside an outer layer `vendor` that its users declare and order, and
  dx-styles writes every name in full (`vendor.acme.components`). Layer names follow the rule of the 1.x `layer`
  option: CSS identifiers separated by dots, none of them a CSS-wide keyword. 2.0 also counts `revert-rule` as such a
  keyword, for the 1.x option too, where 1.7 accepted it. A sublayer name is one identifier.
- **`after`** names the layers of the dx-styles kits this build is built on, as those kits publish them in their
  `package.json` (see "A kit built on another kit").
- **`preprocessor`** tells dx-styles what WyW's preprocessor is: `"stylis"`, the default, or `"none"` (see "The order
  statement"). `"none"` is for WyW's `preprocessor: "none"` and for a custom preprocessor that leaves nested statements
  in place.
- **The 1.x option.** `layer: "acme"` keeps its 1.7 layering: every rule in that layer, themes included, keyframes
  outside as before, nested layer names as written, and no statement. The rest of its output can change: 2.0's changes
  of `$rtl` and of hashed names reach it, as they reach every build's (see the record on parts and states). `cascade`
  always gives the roles, so `sublayers: []` is a build error that names them. A library on a dotted 1.x `layer` keeps
  it, or moves to `cascade` with the same name and gets the roles.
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
component's own declaration beats both (see the record on themes).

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
- The library's layer and its sublayers are always written in full with dots (`@layer acme.components { … }`), never in
  nested syntax, which Lightning CSS can reorder. Only `@layer reset` stays nested, inside its `components` block.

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

With `cascade` and WyW's stylis preprocessor, the selector keys below, which WyW's `:global()` handling breaks, are
build errors too. WyW keeps only the selector inside `:global(<selector>)`: it drops the text after it, the text before
it unless that text is `& `, every selector nested under it, and the condition of a selector key above it. So the rule
styles the wrong element, applies without its condition, comes out as a rule that browsers drop, or breaks the rules
after it, with no message. A style key at any depth is an error when any item of its selector list (split at top-level
commas):

- holds a non-empty `:global(<selector>)` followed by more text: a pseudo-class, a pseudo-element, a combinator, a
  trailing `&`, or a second `:global(…)`;
- holds text before `:global(` other than a leading `&` or `& `;
- holds a non-empty `:global(<selector>)` and the key's value holds a nested selector key;
- holds `:global(` in either spelling, the `":global()"` block included, below a selector key at any depth, whose
  condition WyW drops;
- is `&:global(<selector>)`, with no space after `&`, which would reach every element that matches the selector;
- holds a selector list inside `& :global(…)`, or stands in a list that mixes `:global(…)` with `& :global(…)`;
- holds `:global()` that is not the whole key: with white space in its brackets, with text before it or directly after
  it, or as one item of a list. With one selector after a space, `:global() .acme-chip` is that selector: it is allowed,
  and is an error with a second `:global(…)` after it or in one list with `& :global(…)`;
- holds `&` anywhere but at its start, below a `:global() .acme-chip` key at any depth (`.acme-dark &`, `& + &`): WyW
  drops the text before `&` and breaks a second one. That includes `:dir(rtl) &` in a style with `$rtl`, which is read
  as `&:dir(rtl)` only in a `":global()"` block; the message says to write `&:dir(rtl)`;
- holds `&` inside `:global(…)`, outside a quoted string: WyW leaves it there as text, and browsers read it as the root
  element;
- holds a `:global(` whose bracket never closes, or a quote or a round bracket without its pair in a comment inside
  `:global(…)`. WyW and stylis read a comment there as text, so in both cases the brackets end in the wrong place: the
  whole style is dropped, or the CSS no longer parses and the rules after it are lost.

The keys of a `":global()"` block are already global selectors. Inside it, also inside its at-rule keys, these are
errors too: `:global(` in either spelling; a declaration directly in the block; `&` in a key that stands directly in the
block; and below such a key, `&` anywhere but at the start of a selector (`.acme-dark &`, `& + &`), except `:dir(rtl) &`
in a style with `$rtl` and outside `$noflip: true`.

Allowed, with no error: one `:global(<selector>)` key with nothing after it and only declarations and at-rule keys
(`@media`, `@supports`, `@container`) inside, also with `$rtl`; with the same limit on what is inside,
`:global(.acme-a), :global(.acme-b)` (stylis splits the list first) and an own key next to a global one
(`&:hover, :global(.acme-chip)`); `& :global(<selector>)` with no nested selector key;
`:global() .acme-chip`, which is that selector, with `&` only at the start of the keys below it; the `":global()"` block
at the top level of a style or inside at-rule keys, whose nested keys are the selectors; `@keyframes :global(<name>)`
keys; `:global(…)` names in `animation` values.

The messages, the first for a key of the first three forms, the second for a key below a selector key; each other form
has a message of its own that names the key and what to write:

- `dx-styles: <place> uses "<key>". WyW keeps only the selector inside :global(…) and drops the rest of the key and
  every selector nested under it, so the rule styles the wrong element. Write the selectors as keys inside a
  ":global()" block ({ ":global()": { ".acme-chip": { … } } }), or, for a condition on an ancestor of this style's
  element, a key without :global() (".acme-dark &").`
- `dx-styles: <place> uses "<key>" inside "<parent key>". WyW drops the parent selector of a :global() rule, so the
  rule applies without its condition. Write the condition into the selectors of a ":global()" block at the top level
  of the style.`

The 1.x `layer` option and builds without `cascade` accept these keys with no error and, in a style without `$rtl`,
compile them as 1.7 does; the docs warn about them.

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
- What needs no tier above `components`: custom properties that a theme or palette class sets on the component's own
  element, which the component reads with a default; theme-keyed rules, which stay in `components`, keyed under the
  theme's selector; contextual rules for nested components, which stay in `components`, keyed under the parent part's
  selector, and prefer a custom property that the parent sets and the nested component reads; application overrides,
  which go in the application's layers or unlayered CSS, or in a downstream kit's own layer after the base kit; and page
  rules on a host or on `::part()`, which beat shadow rules whatever the layers. Only a contextual rule that must beat a
  nested component's rules whatever their specificity needs the later tier, and in this version the library writes it by
  hand.
- One rule covers all CSS that a library writes into its own layer outside dx-styles: a utilities file, a hand-written
  `layers.css`, a run-time `<style>`, a sibling package, a framework's scoped style blocks, and the rules that a style
  cannot carry in every build: `@position-try`, `@font-face`, `@property`, `@counter-style`, `@page`,
  `@font-feature-values` and `@font-palette-values`, inside the library's layer, and `@keyframes` at the top level. Such
  CSS opens with the statement the library's build writes: the layers of its published `"dx-styles".layers` list before
  its own layer (see "A kit built on another kit"), then its own sublayers. A library with no base writes its own
  sublayers only, `@layer acme { @layer tokens, themes, components, utilities; }`. A kit built on acme writes
  `@layer acme; @layer northwind { @layer tokens, themes, components, utilities; }`, and a kit two levels down
  `@layer acme, northwind; @layer contoso { @layer tokens, …; }`. A file with an `@import` keeps the statement in a
  file of its own and imports that file first, since CSS allows only layer statements before an `@import`. The same
  layers in full names would keep the import too, but in a library whose build joins such a file with its modules they
  stop a production build of Nuxt (see "The order statement"). Lightning CSS's own bundler keeps only the last of two
  imports of one file, so there each file opens with the block and JavaScript imports it. CSS that
  loads before any dx-styles module would otherwise declare `acme.utilities` first, below `acme.tokens`, and a
  downstream's file parsed before any CSS of its base would declare the downstream's layer first, so that every
  downstream rule loses to the base. A `layers.css` that also gives applications the top-level order puts that line
  first. The library ships such a file as an export listed in `sideEffects`.
- A library generates every hand-written statement from the constant that feeds `cascade.sublayers`, with its chain.
  When it adds a sublayer, it updates every hand-written file of every package in the family in the same release: a
  stale statement loaded first places the new name after the last name it declares, above `components` and `utilities`,
  with no error.
- A library's base styles take one of four forms: `& :where(<element>)` rules inside `@layer reset` (recommended),
  which style every matching descendant of the library's part, children that the application renders into it
  included, on every property that the application does not set in a layer after the library's or unlayered, and
  leave application elements outside the library's parts alone; element rules as keys of a `":global()"` block
  inside `@layer reset`, which style every matching element of the page and need stylis; a hand-written file in a
  declared sublayer before `themes` (`acme.base`) that opens with the statement its build writes, which is also how
  a library layers its own unlayered global file; or an opt-in file that applications import into their own reset
  layer (`@import "acme/baseline.css" layer(reset);`).
- Applications override a library from their own layers or from unlayered CSS, never from inside the library's layer:
  a sublayer added later would change the priority of rules written there, and layer names belong to the library's
  build. Themes that an application writes go in a layer after the library's, or unlayered, never into
  `acme.themes`, where they would compete with the library's own themes by order.

### The order statement

Every CSS module that dx-styles emits with `cascade` carries the sublayer statement before its first layered rule:

```css
@layer acme { @layer tokens, themes, contrast, components; }
```

With a dotted layer the block has the same name, `@layer vendor.acme { … }`. With `after` a statement of every library
layer below the kit, base first, stands before the block: `@layer acme; @layer northwind { … }` (see "A kit built on
another kit"). This record calls the two together the statement.

dx-styles writes it once in a module, as a rule of its own, printed verbatim. Every dx-styles call that emits CSS,
`keyframes()` included, puts this rule first, and WyW prints equal rules once, where the first of them stands, so it
opens the module's CSS. The order relies on WyW printing the rules of a module in the order of its calls, which WyW
does today with every preprocessor but does not promise; tests pin it on the locked WyW and, each week, on the newest.
A module whose rules have no text gets no statement.

The sublayers are named inside a block because of how applications treat a library's file. cssnano moves a rule into
an earlier block of the same layer when no other rule stands between, so a statement between two rules of one sublayer
can become the last thing in the file. PostCSS prints it there without its semicolon, and a build that joins the files
afterwards, as Nuxt's production build does, stops with `Unexpected token AtKeyword("layer")`. In a library that joins
its modules in one file such a statement stands in front of each module. A block ends by itself. Lightning CSS may
move the block to where an earlier statement names the layer; the block names every sublayer, so their order holds.

With `preprocessor: "none"` WyW emits each layer nested in its style rule, which needs CSS nesting in the browser or a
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

In one file of several modules Lightning CSS merges the statements; esbuild keeps every one, which does not change the
order. Each module's CSS, as dx-styles emits it, is self-contained, with the statement first, and class names, custom
property names and the statement do not depend on how the CSS is delivered.

### One layer per build

Every style rule that a dx-styles build emits sits in `cascade.layer`. `keyframes()` and top-level `@keyframes` keys
stay outside layers; a `@keyframes :global(<name>)` key inside a nested key stays in the layer block with the rest of
that key. Against each application layer the library's rules therefore all lose or all win, and unlayered application
CSS always wins. A library that needs some rules to beat an application's utilities has these routes:

- **Animations.** An enter or leave animation beats normal declarations of any application layer and unlayered ones,
  and loses to `!important` ones, such as Tailwind's `!` modifier. With `animation-fill-mode: both` or `forwards`, a
  finished animation keeps its end value above the application's utility for as long as the state attribute stays:
  use `backwards` or no fill, or remove the state attribute when the animation ends. Under `prefers-reduced-motion`, a
  library that sets `animation: none` drops the state, and the utility wins; a near-zero duration with a fill holds
  the end value, and the common application reset `*{animation-duration:.01ms!important}` does the same. The library
  chooses between the two.
- **A trailing layer.** A hand-written stylesheet in a top-level layer of the library's own, such as `acme-final`, which
  the application places after its utilities: `@layer properties, theme, base, acme, components, utilities,
  acme-final;`. A trailing layer that the application's statement does not name is appended after every name it does
  name, provided the statement is parsed before any of the library's CSS: the statement is the first rule of the first
  stylesheet the application loads ("Where the statement goes", below). Next.js App Router (Turbopack and webpack, with
  the library imported from server or client components), React Router framework mode, SvelteKit and Nuxt kept that
  order on eager, lazy and client-navigated routes, in development and production (on routes that render the library;
  the host table gives Nuxt's exception and the browsers that read each host). A statement that leaves the trailing
  layer out ran in Next.js 16.5.1 (Turbopack dev and build, webpack build) and React Router 8.5.4 (dev and build), and
  the trailing layer ranked last in every read, in Chromium. When a module that uses the library is imported above the
  statement's file, some hosts parse the library's CSS first: Turbopack in `next dev` and `next build`, webpack in both
  in the pages router and when the library's CSS is imported through server components only, a Vite application, React
  Router and SvelteKit in development after hydration, the SvelteKit build, and a React Router build in which only the
  root imports the library. The builds of SvelteKit and of a Vite application can do so with the import below the
  statement's file too, as the host table says. Then the application's layers beat the library's layers, and its
  trailing layer loses to them, with no error. The diagnostics report it when they are called for the trailing layer,
  with `utilities` as the layer it must follow; that call covers only application layers. A base library that keeps the
  utilities its props apply above the libraries built on it uses such a layer; a base with a trailing layer and a
  library built on it need the statement `@layer acme, northwind, acme-final;` even in an application without layers of
  its own.
- **Hand-written layers before and between.** A library may also keep CSS it writes in top-level layers of its own
  before or between the application's layers, not only after the build's layer. The application's statement names
  every such layer and is parsed before any of the library's CSS, and each such layer gets its own call of the
  diagnostics. The build's own output still sits only in `cascade.layer`. CSS that only has to rank below the components
  goes into a sublayer before `components` instead, which the build's statement orders.
- **A layered `!important`**, as a last resort. It beats unlayered normal and important declarations, important
  utilities in later application layers and normal inline styles. Only an `!important` in an application layer
  declared before the library's, or an inline `!important`, beats it. For a kit built on another kit, the base's
  layer is such an earlier layer: a base's `!important` is final for its downstreams.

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
  lists: contoso above emits `@layer acme, northwind; @layer contoso { @layer tokens, themes, components; }`. Listing
  the whole chain (`["acme", "northwind"]`) gives the same statement while each base's published field is current, and
  picks up a base's newer chain from that base's own field when a kit between has a stale field; the build's read of
  each base's own list (below) does the same when only the direct base is listed (under Yarn PnP, when this package
  provides the base's peers). Every kit of the chain then keeps its order whatever order the bundle loads them in, also
  without an application statement, when every kit of the chain builds with `after` and its bases' fields are current.
  This holds for the layers that the kits' builds declare. A top-level layer that a base writes by hand is in no
  published list: `acme-base`, meant to rank below `acme`, ranks above a downstream whose CSS loads first, unless a
  package of its own publishes that layer and `acme` lists it in `after`, or the application's statement names it.
  Bases that do not build on each other keep the order in which they are listed; on the page, such kits rank in the
  order the page first loads them.
- A kit may list a base inside its own outer layer: `cascade: { layer: "vendor.northwind", after: ["vendor.acme"] }`
  emits `@layer vendor.acme; @layer vendor.northwind { @layer tokens, themes, components; }`.
- `after` does not order the kits against the application's layers and does not place a trailing layer; those still
  need the application's statement, naming every kit.
- **The published field.** A kit with `cascade` may write `"dx-styles": { "layers": [...] }`. When the field is
  present, the build checks that it equals what the build declares: the merged chain, then the build's full
  `cascade.layer`. A build whose `cascade.layer` lies inside the last entry of its package's field (such as a second
  build in `acme.utilities`, which is no route for utilities; see Alternatives) is checked against that entry's chain,
  not against its own layer: the field must equal the build's merged chain, then that entry. A kit that no one builds on
  needs no field. Every 2.x reader follows three rules:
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
  that has a `name`, passing one without a name that declares no dependencies and no workspaces and stopping, with no
  package, at one without a name that declares dependencies or workspaces, at a `node_modules` folder and at the file
  system root. For each dependency and peer dependency it reads `node_modules/<name>/package.json` upward from the
  package root, or Yarn PnP's record of the package's dependencies, never through the package's `exports`, which may
  hide `package.json`. It resolves each package once in a build process and keeps the result, so an edit of a kit's
  field reaches a running development server only after a restart.
- **How the build merges the lists.** From each published list, the build takes only that every name before the
  publishing kit's own layer ranks below it, and it merges each base's own published list the same way, finding the
  base's own bases among its dependencies and peer dependencies, from the base's own folder. A cycle among those
  relations is a build error. Bases that do not build on each other are never a contradiction.
- **Build errors**, each with a message that names the fix: a name that no dependency publishes (the message lists
  what each dependency publishes, and says that the application orders its own layers in its statement); this build's
  own layer; a dotted prefix of it or a name inside it; a sublayer of a published layer, such as `acme.components`,
  which would declare that sublayer before the base's own statement does and change the base's role order; a name
  that is not a CSS layer name, or one listed twice; a `"dx-styles"` field, a dependency's or this package's own, that
  is not an object, whose `layers` is not a non-empty list of CSS layer names, or whose `layers` lists a name twice,
  each with its own message that names the package; a `package.json` that the build reads and that is not valid JSON or
  does not hold an object; a cycle among the published relations; a published chain that holds this build's own layer; a
  compiled file that belongs to no package by the walk rule while `after` has entries, whose message names where the
  walk stopped (a nearest `package.json` that declares dependencies or workspaces but no `name`, no `package.json` with
  a `name` in the file's folder or above, a `node_modules` folder that the walk reached first, or a file name that is
  not a path); and this package's own field when it differs from what the build declares (when the field lists more bases
  than the build declares, the message first gives the `after` that declares them, and then the field for a kit that is
  not built on them; for a build inside the field's last entry, the message says to list in its `after` the kits that
  the build of that entry lists, and gives the list that it would then declare). When a dependency publishes no layers
  (it has no `"dx-styles"` field, or a field without `layers`), and its name without the scope is the `after` entry or
  it depends on dx-styles itself, the message for that entry first gives the field that a library built with `cascade`
  needs, and says to leave the entry out of `after` for one built with dx-styles 1.x or another tool. A library whose
  CSS is in a layer (the 1.x `layer` option) is then ordered by the application's statement; over an unlayered library,
  every rule of this build loses, so this build stays unlayered until that library's CSS is in a layer. When the kit
  that publishes the name is only a devDependency of this package, the message says so and asks to list it in
  `peerDependencies`; when a package in this package's `dependencies` or `peerDependencies` is not installed, the
  message says so and asks to install it (an optional peer only when its name, without the scope, is the entry). A base
  that moves its CSS into a layer says so in its changelog.
- So `after` names only layers that a dependency publishes. A kit placed inside an application's layer
  (`layer: "components.acme"`, inside Tailwind's `components`) writes that layer's name into its own CSS and into its
  downstreams' statements, so on a page with a kit built on it, only the application's statement, parsed first and
  naming that kit, orders the layers: `@layer properties, theme, base, components, northwind, utilities;`. A kit that
  lists a deeper base alone (`["acme"]` while built on northwind) is accepted and leaves northwind out; the guide says
  to list the kits a kit is built on.
- A downstream's `components.reset` ranks above every rule of its bases, as all its layers do. Its element resets
  therefore restyle base components inside its parts, and its `:global()` resets restyle every base element on the
  page. A downstream normalizes only elements it renders itself, with declarations on `&` itself, inside `@layer reset`,
  in its own parts' styles, or it ships its base styles in the fourth form: an opt-in file that applications import into
  a reset layer declared before the base (`@import "northwind/baseline.css" layer(reset);`).
- A downstream kit sets `after` to the layers of the kits it is built on and lists them in `peerDependencies`.
  Renaming a kit's layer, or building it on another kit, is a breaking change for the kits built on it: their CSS,
  built earlier, does not declare the new layer, and until they rebuild, that layer ranks above them when they load
  first.

### The application's layers

dx-styles never writes the application's layer names into a library's CSS. Applications write one statement, as the
first rule of the first stylesheet they load:

| Setup | Statement |
| --- | --- |
| No layers of its own | none while no library on the page has a hand-written top-level layer and every kit built on another builds with `after`: unlayered application rules always win over the library; only element resets move into a layer (the diagnostics warn). A library with a trailing layer needs `@layer acme, acme-final;` (with a downstream, the row "A base with a trailing layer, and a kit built on it"). One with a layer below its build's needs `@layer acme-base, acme;`, since `acme-base` ranks above the components when a component's CSS loads first, unless the library orders the two itself: with one stylesheet that opens with `acme-base`, while no kit built on the library loads before it, or with a package of its own that publishes `acme-base` for the library's `after`. A downstream built without `after` needs `@layer acme, northwind;`: a bundle that imports each module's own CSS first declares the downstream's layer before its base's, and every downstream override loses |
| Tailwind CSS v4 | `@layer properties, theme, base, acme, components, utilities;`, above `@import "tailwindcss"` in the Tailwind entry file (a separate reset goes into `base` or a layer before it) |
| Tailwind CSS v4, a library inside its `components` (`layer: "components.acme"`) | none when Tailwind's CSS is parsed first (Tailwind's own file declares these layers); otherwise this statement, first: `@layer properties, theme, base, components, utilities;`. This placement writes the application's layer name into the library's CSS and its downstreams' statements. With a kit built on it, the application always needs a statement, first, that names that kit: `@layer properties, theme, base, components, northwind, utilities;` |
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

**Where the statement goes.** The statement is the first rule of the first stylesheet the application loads: a CSS file
that it imports first in its root layout or root route, or the first entry of a host's configured stylesheets
(`angular.json` `styles`, Nuxt's `css`). With Tailwind CSS v4 that file is the Tailwind entry file, and the statement
goes above `@import "tailwindcss"`. SvelteKit and Astro need the statement in a `<style>` element of the page's head,
before every stylesheet. When a module that uses a library is imported above that file, some hosts parse the library's
CSS first: Next.js with Turbopack, Next.js with webpack in the pages router and, when the library's CSS is imported
through server components only, in the App Router, a Vite application, React Router and SvelteKit in development after
hydration, the SvelteKit build, and a React Router build whose root alone imports the library. With the import below
that file, two builds still link the library's CSS first when it is a file of its own: SvelteKit's, once the root layout
and a page use the same library, and that of a Vite application that puts the library into a chunk of its own. In each
of these cases the application's layers beat that library's layers, and a trailing layer of that library loses to them,
with no error.

The browser reads in this table come from Chromium only, except these production builds, which the tests under
`test/hosts/` read in Chromium, Firefox and WebKit: Next.js 16.5.1 and React Router 8.5.4 with eager routes, for the
application's statement in the first stylesheet that the root layout or root route imports and for a kit imported above
it, and SvelteKit 3.5.2, whose build loads the CSS of two kits that only one page imports in the order of its imports.

| Host | Place | Checked |
| --- | --- | --- |
| Vite application | first import of the entry module (`src/main.ts`); when the build puts a library into a chunk of its own, a `<style>` element with the statement in the head of `index.html` | Vite 8.4.2, in development and in a build; one Vite 8.1.6 build. With the library in a chunk of its own (`codeSplitting`), the build links that chunk's CSS before the entry's, and the statement that the entry imports loses |
| Angular CLI application | first entry of `styles` in `angular.json`, a file that holds only the statement | Angular CLI 22.3.1 with server rendering, prerendering and `ng serve`: the styles bundle follows the order of `styles`, Beasties' inlined critical CSS keeps every statement, and component styles come after the global styles in the server HTML and in the browser. Listed after a library's CSS, the statement loses: the reset layer beat the library on every button read in a production server-rendered build |
| Next.js App Router | first import of `app/layout.tsx` | Next.js 16.5.1, with libraries imported from server or client components: the statement stayed first in `next dev` and `next build`, Turbopack and webpack, on eager, lazy (`next/dynamic`, `await import()`) and navigated routes. It also stayed first with `experimental.cssChunking` `"strict"` (webpack), with `"graph"` (a Turbopack build) and with `inlineCss`. A module that uses a library, imported above that file, puts the library first under Turbopack. Under webpack it does so when the library's CSS is imported through server components only; webpack kept the layout's CSS first when a `"use client"` module sat before the library's CSS import. `"strict"` is webpack-only: under Turbopack, `next dev` exits with an error and `next build` fails |
| Next.js pages router | first import of `pages/_app.tsx`; the libraries in `transpilePackages` | Next.js 16.5.1, Turbopack and webpack, in development and in a build. Without `transpilePackages` a route that uses a library answers 500 in development, and the build fails with `Unknown file extension ".css"`. A module that uses a library, imported above that file, puts the library first. webpack's development server sends a page without stylesheets, which JavaScript adds |
| React Router framework mode | first import of `app/root.tsx`; the libraries in Vite's `ssr.noExternal` | React Router 8.5.4 and 7.18.7: dev follows module order after hydration (its first paint is right); the build follows it when only the root uses the library |
| SvelteKit | a `<style>` element with the statement, first in the head of `src/app.html`, above `%sveltekit.head%`; the libraries in `ssr.noExternal` | SvelteKit 3.5.2, in development and in a build; 3.5.3 and 3.7.0 too. A statement in the file that `src/routes/+layout.svelte` imports first is not reliably right in development: SvelteKit loads the layout and the page side by side, and the page's CSS came first in 5 of 200 loads, and in 94 of 96 loads of a page that imports a plain CSS file. In the build it loses once the layout and a page use the same library: the build links that library's CSS before the layout's, whatever the order of the imports. Below `%sveltekit.head%`, the `<style>` element loses in the build. A build whose Content Security Policy forbids inline styles (`style-src 'self'`) blocks the element, which development does not show; a `<link>` in its place, to a file in `static/` with the statement, holds under that policy (3.7.0) |
| Nuxt | first entry of `css` in `nuxt.config`; the libraries in `vite.ssr.noExternal` | Nuxt 4.7.1: without `noExternal` a route that uses a library answers 500, in development and in a build; the `css` option stays first in dev and build; in dev, a route that does not load a library's JavaScript keeps that library's server-rendered links ahead of the application's CSS |
| Astro | a `<style is:inline>` element with the statement, first in the layout's `<head>`; the libraries in `vite.resolve.noExternal` | Astro 7.5.2, in development and in a static build, with `<ClientRouter />`. A statement in a file that the layout imports first is right in development and loses in the build, which orders stylesheets by how deep in the page's imports they are |
| SolidStart | first import of `src/app.tsx`; a library without a `solid` export condition in `ssr.noExternal` | SolidStart 2.2.5, which runs on Solid 1.9, in development and in a build. In development the server's page has none of the libraries' CSS until hydration by default. It has it with an import of the library's joined stylesheet in `src/app.tsx`, or with `solidStart({ css: { filter: { exclude: /node_modules\/(?!@acme\/solid\/)/ } } })`. Without `noExternal` a route that uses a library without a `solid` condition never finishes loading in development, and no error is printed |
| Tailwind CSS v4, in any host above | the first rule of the Tailwind entry file, above `@import "tailwindcss"`: `@layer properties, theme, base, acme, components, utilities;`; the entry file is the first import above | Tailwind 4.3.5 (`@tailwindcss/postcss`, `@tailwindcss/turbopack`, `@tailwindcss/vite`) writes `@layer properties;` above the statement when a utility in use needs one of its registered properties. It writes its own `@layer theme, base, components, utilities;` where the import was. Neither changes the order the statement sets (Next.js 16.5.1 with Turbopack and webpack, and React Router 8.5.4, dev and build). Written below the import, the statement comes after Tailwind's, and every library layer beats Tailwind's utilities (Next.js Turbopack dev, React Router 8.5.4 dev) |

The docs promise no bundler's tolerance of a wrong import order. Turbopack follows import order, and so do React Router
and a Vite application in development; SvelteKit in development loads the layout and the page side by side, so either
can come first. The builds of the last three follow it inside one CSS file; when the library's CSS is a file of its own,
React Router links the root's CSS first, and SvelteKit and a Vite application link the library's first. webpack follows
import order too for a library's CSS that the root layout reaches through server components only, and keeps the layout's
CSS first when a `"use client"` module sits between the layout and the library's CSS import, a client header or a
library component module with the directive. Nuxt's `css` option keeps the application first. With kits built on others,
the statement names every kit of a chain, bases included, and in Vite's server-rendering hosts the setting that the
table names lists every kit of the chain that needs it.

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
statement to add, and ship in the same release as the `cascade` option (`dx-styles/diagnostics`). For a dotted layer
they check where its outer layer sits. A downstream kit's call takes the application layers its base documents and every
layer of its published list but its own as the layers it follows, and its bases' trailing layers as layers it precedes.
On a Tailwind CSS v4 page the first layer declaration may be Tailwind's `properties`; the diagnostics replay the order
and do not read the statement as one rule. Layer order is per tree: each module carries the statement, so a stylesheet
adopted into a shadow root gets the same order there, and the diagnostics take a shadow root as their root.

### Scope: the builds dx-styles runs in

dx-styles runs in the builds that WyW integrates with (Vite, Rollup, esbuild, webpack, Next.js, the CLI). dx-styles'
CI runs Vite, Next.js with Turbopack and with webpack, and the CLI, and one Rollup build that checks hashed names. The
esbuild integration, and webpack outside Next.js, run the same transform and are not tested; only the Vite integration
and the CLI write the metadata of the styling manifest (the record on the styling manifest and diagnostics). A library
transforms every module that calls dx-styles in its own build; its component files may be published as source.
Frameworks whose own compiler owns TypeScript, such as the Angular CLI and ng-packagr, offer no hook for WyW: a kit
built for them keeps its styles in a package built by WyW, and its applications consume the CSS and the published
values. An Angular application that authors styles or themes builds with Analog (`@wyw-in-js/vite`), or stays on the
Angular CLI and keeps them in a package of its workspace built by WyW's Vite integration; that package has its own
`cascade.layer` after the kit's, or none, and its CSS is listed in `angular.json` `styles` after the kit's CSS. An
Angular application that copies a kit's styled source builds with Analog. Kits that publish components for the
application's compiler (svelte-package, Solid's `solid` export condition) run WyW's CLI over the style modules that
their build emits as JavaScript. A kit that ships packages for several frameworks, or whose packager runs no WyW, may
keep its style modules in one framework-free package built by WyW's Vite integration; its framework packages import it
and never compile its style modules themselves.

Such a styling package's JavaScript imports no CSS: CSS that a package's JavaScript imports never reaches an Angular
CLI page, eager or lazy, and nothing reports it. It ships one joined stylesheet, which Angular CLI applications list
in `angular.json` `styles`, and the per-module CSS files of a second Vite build, which framework packages for hosts
that follow import order import from their component modules. Every build of one kit reads one WyW options file, so
all builds give equal names. A styling package built this way, listed in `angular.json` `styles` after the
application's statement file, and per-component CSS through `styleUrl` under ViewEncapsulation.None, rendered styled
in an Angular CLI 22.3 application (on dx-styles 1.7.1 output with this layer shape written by a build step); a test
that runs both on this version's output is to come.

A kit that publishes through svelte-package, or another tool that emits JavaScript without bundling it, runs WyW's CLI
over the emitted `.js` style modules, with `--source-root`, `--insert-css-requires` and `--out-dir` on the output
folder and `-t -m esnext --output-metadata`, never over `.ts` sources. Until WyW's CLI rewrites modules that emit no
CSS, every dx-styles call sits in a `.ts` style module that also emits CSS. A call in a `.svelte` file, or in a style
module that emits no CSS, stays a run-time call: the page renders unstyled, or with custom property names that differ
from the CSS. A `defineParts`, `extendParts` or `composeParts` call left in a kit's JavaScript keeps its run-time
values, but applications whose WyW reads it must evaluate the module, and under `eval.strategy: "static"` they fail. An
application that runs `@wyw-in-js/vite` with its defaults does not repair a published style module that emits no CSS:
its own CSS takes the name that WyW's evaluation gives, while the page runs the call. Once dx-styles' development
warning for run-time calls ships, it reports a styling call that runs untransformed, such as `css()` or `createVar()`,
in development, in the browser console. It never reports a `defineParts`, `extendParts` or `composeParts` call, and in
production nothing reports either kind.

### Build errors

An error on a style first names the module's file and the call, the `<place>` of the messages above:
`src/button.styles.ts: css() "button"`.

- A `cascade` that is not an object, and a `sublayers` or an `after` that is not a list.
- Setting both `layer` and `cascade`.
- `cascade` with `output: "atomic"`: an atom's name carries no layer, so a layered build and an unlayered build would
  share atoms.
- A layer or sublayer name that breaks the rules above; a `sublayers` list without the three role names in their
  order; `sublayers: []`.
- A `preprocessor` other than `"stylis"` or `"none"`.
- A `sublayer` option outside its call's range, or without `cascade`.
- A nested layer in a style other than `@layer reset { … }`.
- The errors of `after` and the published field listed in "A kit built on another kit".
- With `preprocessor: "none"`, an at-rule key in a style other than `@media`, `@supports`, `@container`, `@layer` and
  `@starting-style`.
- With stylis, a `@keyframes` key whose name is not `:global(…)` inside a nested key of a style, and any
  `@font-feature-values` key.
- With stylis, a style key that WyW's `:global()` handling breaks, as "At-rule keys that stylis breaks" lists, with the
  message for its form.
- An unknown key in `cascade`. For `anchors` and `placement`, which would place the library among the application's
  layers, the message points to the diagnostics and to the statement that applications write.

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
  which load order decides. Restricting free names later would break code, while relaxing the error does not. With
  stylis, nested names written as dotted names into the top-level statement lose their order under Lightning CSS when
  the block of the higher name comes first.
- **A fixed `utilities` or `base` role.** Kits disagree on the number and the meaning of such tiers; a library
  declares the names it needs.
- **Several top-level layers per library**, by default or as a build option. It allows interleaving, but applications
  must keep longer statements in order, the names clash with Tailwind's, and every name lands before Tailwind's when
  the library's CSS loads first. Astryx ships three top-level layers, one of them named `reset`, with a README warning
  about where the statement goes; StyleX's `useLayers` names the application's layers, which works because StyleX
  compiles in the application. A kit that documents interleaving points is served by hand-written layers around one
  build.
- **A second dx-styles build for a library's utilities**, with `cascade: { layer: "acme.utilities" }`. An application
  that loads one of its modules before the library's others declares `acme.utilities` below the main sublayers, with no
  error, and every utility loses to the component rules. In a Vite library build with one file per module, an import of
  the library's statement file at the top of the module does not prevent it: the build drops that import. So in this
  version a library writes its utilities by hand.
- **A WyW rule kind for prelude text.** WyW would then promise the place of the statement, but every user's build would
  depend on a new WyW release, which dx-styles cannot require: the bundler integration pins the transform. It remains a
  follow-up that would replace the verbatim rule.
- **A copy of the statement in front of every layered rule**, which stylis moves to the top level. The order then does
  not rely on WyW's rule order, but WyW keeps that order with every preprocessor, and each copy is a statement that
  cssnano can leave at the end of a file, also in a library with one file per module.
- **The statement in full names**, `@layer acme.tokens, acme.themes, acme.components;`. Once in a module it is enough
  for a library with one file per module. In a file of several modules it still stands between two rules, so a library
  that Rollup joins, or Vite with esbuild or without a minifier, stops the same build. It has three advantages.
  clean-css 5 keeps it, and drops the nested statement with a warning, so that the first rule of each sublayer orders
  them; jsdom 26.0 to 27.0 read it, and drop a stylesheet with a nested one; and Lightning CSS leaves a hand-written
  `@layer acme.utilities { … }` that no statement of the library precedes where it is, and moves it behind the
  sublayers with the nested one. Writing both forms in each module does not help: clean-css then drops both.
- **Empty blocks**, `@layer acme.tokens {} @layer acme.themes {}`. esbuild joins them into a statement in full names,
  and clean-css and csso drop them. A statement inside `@media all { … }` passes the same builds as the nested one, but
  cssnano 7 loses its order.
- **An advice to minify the library's CSS with Lightning CSS.** It is one setting, but each library has to find it,
  and the failure appears in another project.
- **`cascade` only with stylis.** Smaller, but it strands users of `preprocessor: "none"` who move from `layer`.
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

Every case below is, or becomes, a test in the repository: browser tests under `test/browser/`, unit tests and pipeline
tests that read the CSS a build writes (`test/` and `test/pipeline/`), and builds of small applications (`test/hosts/`):
production builds in Next.js, React Router, SvelteKit and Nuxt, and development servers of SvelteKit and Nuxt. The
browser tests and the applications run in Chromium, Firefox and WebKit; the browser tests that the table cites passed in
Chromium 160, Firefox 162 and WebKit 27.2. `cascade-*.test.ts` and `kits-on-kits.test.ts` under `test/browser/`, the
pipeline tests and the applications read the output of this version's build; the other browser tests that the table
cites read CSS written by hand, or recorded from WyW's transform and from the minifiers. There the library's statement
is in full names. The Test column names the test that shows a row; a row, or a part of one, that has no test in the
repository yet says "to come". A browser result that has run in Chromium only says "checked in Chromium only". The
record is not accepted before the tests pass in all three engines.

| Case | Result | Test |
| --- | --- | --- |
| Application `@layer reset, base, components, utilities` alone | utilities win over the reset | `test/browser/layer-order.test.ts` |
| The same after library CSS whose statement names `theme, base, acme, components, utilities` | the reset is appended last and wins over the application's utilities | `test/browser/layer-order.test.ts`, `test/browser/library-layers.test.ts` |
| Two libraries whose statements name the application's layers, then Tailwind-like CSS | the second library is appended after `utilities` | `test/browser/layer-order.test.ts`, `test/browser/library-layers.test.ts` |
| Tailwind-like CSS first, then the library | the library is appended after `utilities` | `test/browser/layer-order.test.ts`, `test/browser/library-layers.test.ts` |
| Library CSS with only its own layers, loaded before the application's CSS | it loses to the application's utilities, and the application's reset stays below its utilities | `test/browser/library-layers.test.ts` |
| A nested layer's rule against its parent layer's own rule of lower specificity, normal declarations | the parent's rule wins | `test/browser/layer-order.test.ts` |
| A statement inside a style rule | browsers ignore it (WPT `css/css-nesting/nesting-layer.html` passes in all three engines); a Vite 8 build minified by Lightning CSS fails on it | `test/browser/nested-layer-statement.test.ts` and `test/browser/fit/nested-layers.test.ts` for the browsers; `test/pipeline/cascade.test.ts` for the Vite 8 build |
| The statement in a module, stylis 4.3.6 and 4.4.0, a preprocessor function and `preprocessor: "none"`, WyW 2.7.2 and 2.8.1 | the build prints it once, before every layer block, whichever of `createGlobalTheme()`, `createTheme()`, `css()`, `recipe()`, `slotRecipe()` and `keyframes()` is first, also in a module that uses styles of another; in builds of Vite, Rollup and WyW's CLI too; read from the built CSS | `test/cascade-option.test.ts`, `test/cascade-stylis-versions.test.ts`, `test/pipeline/cascade.test.ts` |
| A library whose modules end with two rules of one sublayer, each of its files minified by cssnano 10, the results joined and minified by Lightning CSS 1.32, as Nuxt's production build does with cssnano 9 | the build passes and the sublayers keep their order, for one file from Vite with Lightning CSS, with esbuild and without a minifier, for one file per module, for modules that Rollup joins and for WyW's CLI; with a statement in full names before every rule all but the first stopped; read from the text. In Nuxt itself, with kits built by Vite with one file per module and no minifier, in Chromium | `test/pipeline/cascade.test.ts`; `test/hosts/nuxt.test.ts` for Nuxt |
| A hand-written `@layer acme.utilities { … }` without the library's statement, loaded before the first module under an application statement that names `acme` | it ranks lowest, and after Lightning CSS 1.33 it ranks last; with the full statement it ranks last before and after; read from the text | `test/pipeline/cascade.test.ts` |
| A hand-written file of a library that imports another, behind the statement in full names and behind the block, in a Vite 8 build | behind the full names the import stays and the order holds; behind the block the build drops the import; read from the text | `test/pipeline/cascade.test.ts` |
| Verbatim statement rule, `preprocessor: "none"` | no statement is inside a style rule; it orders layer blocks that stay nested in style rules, before a minifier and after Lightning CSS 1.32 and 1.33, esbuild 0.28 and cssnano 10, in all three engines | `test/cascade-option.test.ts` and `test/pipeline/cascade.test.ts` for what the build prints; `test/browser/nested-layer-statement.test.ts` and `test/browser/cascade-order.test.ts` for the order |
| A theme class and a component rule that set one property on one element, from two modules built with the same `cascade`, in both load orders, with stylis and with `preprocessor: "none"` | the component rule wins; in all three engines, before a minifier and after the same four | `test/browser/cascade-order.test.ts` |
| `@layer reset { … }` in a style, with stylis and with `preprocessor: "none"` | a component rule beats a rule in `reset` that has a more specific selector; `& > *` there styles the children of the part and not their children; in all three engines | `test/browser/cascade-order.test.ts` |
| Library built with Vite, `@wyw-in-js/vite` and Lightning CSS, one CSS file per module | every emitted file that has layered rules first declares the sublayers in the declared order, by its statements and its blocks; Lightning CSS splits the statement around the blocks; read from the text | `test/pipeline/matrix.test.ts` |
| The layer of every rule that a build with `cascade` emits, for a library in one file, a library with one file per module and an application, after each minifier at both CSS targets (Vite's default and a nesting-capable one) | every style rule outside `@keyframes` sits in a layer of the library, in every emitted file; the rules of the fixture's modules with atomic output, which carry no layer, are left out; read from the text | `test/pipeline/matrix.test.ts` |
| One CSS file with an application statement that names `acme`, then hand-written CSS that opens with the library's full statement and fills `acme.utilities` in nested syntax, then a module, minified by Lightning CSS 1.33 at Vite's default CSS target | `acme.utilities` ranks below `acme.tokens`; with the dotted name the order holds, and with esbuild 0.28 or without a minifier both forms hold; in all three engines | `test/browser/fit/library-layer.test.ts` |
| Three-segment names (`vendor.acme.components`) after an application statement that names `vendor`, Lightning CSS 1.33 | `vendor.acme.components` ranks above `vendor.acme.themes` in both load orders of two component files, with the theme file last, at Vite's default CSS target and at a nesting-capable one, in all three engines; in the output of this version's Vite 8 build under such a statement, after a further pass of Lightning CSS 1.33, esbuild 0.28 or cssnano 10 at Vite's default CSS target, `vendor.acme.tokens`, `vendor.acme.themes` and `vendor.acme.components` are declared in that order, read from the text | `test/browser/fit/nested-layers.test.ts`; `test/pipeline/cascade.test.ts` for the text |
| An attribute-keyed theme in `themes` against the `:root` defaults on `<html>`, in both load orders | the theme wins in both orders; kept in `tokens`, it loses to the defaults when its module loads first; in all three engines | `test/browser/fit/theme-ranges.test.ts` |
| A global theme keyed by an attribute, or by a media condition, in `contrast` against a theme class in `themes` on the same element | the `contrast` theme wins with its module loaded before the class's; an attribute theme kept in `tokens` loses to the class, even with its module loaded after the class's; in all three engines | `test/browser/fit/theme-ranges.test.ts` |
| Two nested layer names of one parent that no statement orders, as the 1.x option leaves them, in seven load scenarios (one module; two chunks in both orders; one bundled file in both orders; two chunks under an application statement in both orders) | the name meant to rank lower wins in four of them, with or without a minifier; in all three engines | `test/browser/fit/nested-layers.test.ts` |
| The order of nested names declared as dotted names in the top-level statement, or in a nested statement inside the parent's block | in stylis's output the dotted form loses its order under Lightning CSS 1.33 wherever the block of the higher name comes first, and holds under esbuild 0.28; a nested statement in a top-level block of the parent holds under both in every load order run; in all three engines | `test/browser/fit/nested-layers.test.ts` |
| A utilities file in `acme.utilities` loaded before any module | without the full statement `acme.utilities` ranks below `acme.tokens` and `acme.components`; with it, above both; in all three engines | `test/browser/fit/library-layer.test.ts` |
| A hand-written file with a stale statement, which lacks a sublayer added later, loaded first | the new sublayer is declared after the last name of the file, above `components` and `utilities`; read from the text of the file and of a built module; its rank in a browser is checked in Chromium only | `test/pipeline/cascade.test.ts` for the text; to come: the browser read |
| A downstream's hand-written dotted file parsed before any module of its base | without the chain the downstream ranks below its base; with `@layer acme, northwind.…;` it ranks above; in all three engines | `test/browser/fit/host-statements.test.ts`, `test/browser/kits-on-kits.test.ts` |
| `@position-try`, `@font-face`, `@property`, `@counter-style`, `@page`, `@font-feature-values` and `@font-palette-values` in a hand-written file inside the library's layer, and `@keyframes` at the top level | kept by every minifier at both CSS targets (Vite's default and a nesting-capable one) and in effect where read, in all three engines; for `@page`, `@font-feature-values` and `@font-palette-values` only the rule's presence in the CSSOM was read | `test/browser/fit/at-rule-keys.test.ts`, `test/browser/fit/at-rules.test.ts` |
| Every at-rule key in a style of a build with `cascade`, with stylis 4.4.0 and with `preprocessor: "none"`; unminified and after Lightning CSS 1.32 and 1.33, esbuild 0.28 and cssnano 10, at both CSS targets | with stylis, a top-level `@keyframes` key and `@font-face`, `@property`, `@counter-style`, `@position-try`, `@media`, `@supports`, `@container`, `@layer reset` and `@starting-style` keys apply, `@scope` styles the style's element inside its root, and a `:global(…)` keyframes name runs inside a selector key and inside `@media`; without stylis, `@media`, `@supports`, `@container`, `@layer reset` and `@starting-style` keys apply; in all three engines; `@page` and `@font-palette-values` keys are kept with stylis in a default Vite 8 build, read from its CSS; a `@keyframes` key with another name inside a nested key, a `@font-feature-values` key and, without stylis, every other at-rule key are build errors | `test/browser/cascade-at-rule-keys.test.ts`; `test/pipeline/cascade.test.ts` and `test/cascade-option.test.ts` for the kept rules and the errors |
| The at-rule keys that `cascade` refuses, in recorded output of WyW's transform without that check, with stylis 4.4.0 and without stylis | with stylis, a `@keyframes` key in a selector key never runs, and a `@font-feature-values` rule whose only block is `@styleset` is dropped; without stylis, a nested `@scope` applies with the reverse meaning, and after Lightning CSS at Vite's default CSS target it matches every scope root on the page; the other keys have no effect, or Lightning CSS refuses them, except `@property` and `@position-try`, which apply after Lightning CSS at that target; in all three engines | `test/browser/fit/at-rule-keys.test.ts` |
| Selector keys with `:global(…)` in a style, with stylis | under `cascade`, each refused form listed above is a build error with its message, and the allowed forms and the `":global()"` block compile to their selectors in `acme.components`; under the 1.x `layer` option and without an option the refused forms build with no error, and a set of them without `$rtl` gives the same CSS as 1.7.1; read from the built CSS | `test/cascade-option.test.ts`, `test/pipeline/cascade.test.ts`, `test/layer-dx-byte-identity.test.ts`; to come: what the refused forms compile to |
| `:global()` element rules and `& :where(<element>)` rules inside `@layer reset` | the first styles every matching element of the page and beats the application's base layers declared before the library's; the second styles the matching descendants of the library's part, an application child inside it included, on a property that the application does not set, and leaves application elements outside the part alone; with `preprocessor: "none"` the first is dropped; in all three engines | `test/browser/fit/library-layer.test.ts`, `test/browser/cascade-order.test.ts` |
| A downstream's `& :where(button)` reset, with a base's button inside the downstream's part, in both load orders | the reset's padding replaces the base button's own; a reset with a child combinator still strips the border of a base button that is a direct child of the part, read with the base loaded first; a reset rule on `&` alone, in the style of the downstream's own part, leaves the base button's padding alone; in all three engines | `test/browser/cascade-order.test.ts` |
| A trailing layer that the application's statement does not name | appended after every named layer when the statement is parsed first, in all three engines, also over the component rules of this version's output, in both load orders; the same in Next.js and React Router 8 builds, checked in Chromium only; when the library's CSS is parsed first, it loses to the application's `utilities`, in all three engines | `test/browser/fit/one-layer-limit.test.ts`, `test/browser/library-layers.test.ts`, `test/browser/cascade-order.test.ts`; to come: the Next.js and React Router builds |
| A base with a trailing layer and a kit built on it, the base's CSS parsed first, no statement | the downstream ranks above the trailing layer; `@layer acme, northwind, acme-final;`, parsed first, puts the trailing layer last; with the downstream's CSS parsed first, the trailing layer ranks last without a statement; read in SvelteKit 3.5.2 production builds, in all three engines | `test/hosts/sveltekit-final-layer.test.ts` |
| The CSS of a second build in `acme.utilities`, written by hand, against the library's main CSS, whose statement names `acme.utilities` last; unminified, and minified by Lightning CSS and by esbuild | loaded first, `acme.utilities` ranks below `acme.tokens` and `acme.components`; loaded after the main CSS, it ranks above both; in all three engines | `test/browser/fit/library-layer.test.ts` |
| A second build in `acme.utilities`, in a Vite library build with one file per module, the source module importing the library's statement first, in an application that loads that module first | the built module imports its own CSS and not the statement, and the utility loses to the component rule; in all three engines | `test/browser/cascade-order.test.ts` |
| An enter animation against an application utility in a later layer, unlayered, and with `!important` | it beats the first two and loses to the third; a `both` fill holds the end value after the animation, and without a fill the utility wins; in all three engines | `test/browser/fit/one-layer-limit.test.ts` |
| The same animation with a `both` fill under `prefers-reduced-motion: reduce` | with the library's `animation: none` the utility wins; with a 1 ms duration, or under an application reset that sets `animation-duration: .01ms !important` on every element, the end value holds; in all three engines | `test/browser/fit/one-layer-limit.test.ts` |
| A layered `!important` against unlayered, later-layer, earlier-layer and inline declarations | it loses only to an earlier layer's `!important` and an inline `!important`; in all three engines | `test/browser/fit/one-layer-limit.test.ts` |
| Hand-written layers of a library before and between application layers, around one build layer | for a library of five top-level layers with three places for application layers between them, every place holds when the statement is parsed first; one build layer plus one trailing layer loses at least one of the three places; checked in Chromium only | to come: a library with several top-level layers around the application's layers |
| The application's statement first: Next.js (Turbopack and webpack, libraries from server and client components), React Router 7 and 8, SvelteKit, Nuxt and the Angular CLI, dev and build, eager, lazy and navigated routes | parsed before any library CSS on every route that renders the library; in Nuxt's development server, a route that does not load a library's JavaScript has that library's CSS first, as the host table says; SvelteKit has the statement in the head of the page, and in its build a statement that the layout imports comes after the CSS of a library that the layout shares with a page; a module that uses a library imported above it puts that library's CSS first, as the host table says; in all three engines for production builds of Next.js 16.5.1 (Turbopack and webpack, eager routes, the library imported from a server component, a `"use client"` module of its own or a client component) and of React Router 8.5.4 (one eager route); the rest is checked in Chromium only | `test/hosts/next.test.ts`, `test/hosts/react-router.test.ts`, `test/frameworks/statement/statement.test.ts`, `test/frameworks/statement/host-mistakes.test.ts`, `test/frameworks/angular/angular.test.ts`; to come: React Router 7 |
| The statement in a Tailwind CSS v4 entry file, above and below `@import "tailwindcss"` | above, a `properties` layer and an order statement like Tailwind's that follow it change nothing, in all three engines on hand-written CSS; with Tailwind's own output the same holds, and below, every library layer beats Tailwind's utilities, both checked in Chromium only | `test/browser/fit/host-statements.test.ts` for the hand-written CSS; with Tailwind's own output, `test/frameworks/statement/statement.test.ts` for the statement above, in development and in a build, and `test/frameworks/statement/host-mistakes.test.ts` for the statement below, in development |
| A library inside Tailwind's `components`, Tailwind's CSS parsed first, no application statement | the library ranks inside `components`, above `base` and below `utilities`; checked in Chromium only | to come: the library alone beside Tailwind's own CSS |
| A kit built on a library that sits inside Tailwind's `components` (`layer: "components.acme"`), beside a hand-written sheet with Tailwind's statement and layers, in every parse order | with `@layer theme, base, components, northwind, utilities;` parsed first, the library ranks above `base` and below the kit, and the kit below `utilities`; without a statement every parse order gives a wrong order; in all three engines | `test/browser/kits-on-kits.test.ts` |
| A kit built on another, no application statement | when every kit builds with `after`, each kit ranks above its bases in a Vite application in every import order, and in SvelteKit 3.5.2 and Nuxt 4.7.1, in development and production, whether the page imports the base or the downstream first; a kit built without `after` whose CSS loads first ranks below its base, read in SvelteKit and Nuxt production builds; statements that name every kit below change no order that was right before, read on hand-written CSS; in all three engines; in Next.js and React Router builds without an application statement a downstream built with `after` ranks above its base too, checked in Chromium only | `test/browser/kits-on-kits.test.ts`, `test/hosts/sveltekit.test.ts`, `test/hosts/nuxt.test.ts`, `test/browser/fit/host-statements.test.ts`; to come: Next.js and React Router without a statement |
| A kit built without `after`, with an application statement that names the base and then the kit, parsed first, in production builds of Next.js 16.5.1 (Turbopack and webpack) and React Router 8.5.4 | the statement ranks the kit above its base; read on the server's page, in all three engines | `test/hosts/next.test.ts`, `test/hosts/react-router.test.ts` |
| A React Router 8.5.4 production build without the kits in Vite's `ssr.noExternal` | the production server stops on the CSS import of the kit, with `Unknown file extension ".css"` | `test/hosts/react-router.test.ts` |
| A chain of three kits, and two kits on one base, every parse order | with every library layer below the kit in its statement, every order holds, without an application statement and with one that names every kit; two kits on one base rank in the order the page first loads them, both above the base, unless a statement names both; a list that names only the direct base fails in two of the six orders of the chain, unless an application statement parsed first names every kit; an application statement parsed first that names a kit but not its base puts the base above the kit; in all three engines | `test/browser/fit/host-statements.test.ts` on hand-written CSS, `test/browser/kits-on-kits.test.ts` on this version's output |
| A downstream's statement that names a sublayer of its base (`acme.components`), or an application layer (`utilities`), parsed before the CSS of the base and of the application | `acme.components` ranks below `acme.tokens` and `acme.themes`; the application's `utilities` ranks below the downstream and below the application's other layers; in all three engines | `test/browser/fit/host-statements.test.ts`, `test/browser/kits-on-kits.test.ts` |
| A hand-written statement that puts a kit's own layers before its base, parsed before the CSS of both | the base ranks above the kit; in all three engines | `test/browser/kits-on-kits.test.ts` |
| A kit whose statement lacks a layer that its base's chain has gained since, parsed before the other kits | the new layer ranks above the kit; in all three engines | `test/browser/kits-on-kits.test.ts` |
| A kit that gives its base's contract new values with `createTheme()`, its class on the element that also has the base's theme class, in a Vite application that imports the kits in every order, for a chain and for two kits on one base, with and without `@layer acme, northwind;` parsed first | the value of the kit built on the base applies; in all three engines | `test/browser/kits-on-kits.test.ts` |
| Application layers written as dotted names of one parent around the libraries (`@layer app.base, acme, northwind, app.overrides, acme-final;`), parsed first | both application layers rank below the libraries; in all three engines | `test/browser/fit/host-statements.test.ts` |
| `after` and the published field, from a kit whose `node_modules` holds packed kits with ESM-only `exports`, under npm and pnpm, through WyW's transform and its CLI | the statement names every library layer below the kit, base first; the direct base and the whole chain give the same statement; a chain that a base has changed since is read from the base's own field; two kits that list the same independent bases in different orders can both be a base; each error of a name in `after`, of the field and of the published chains has its message; the message for a listed base that is not installed is read through the transform only, and those for a file under `node_modules`, a file with no `package.json` above it and a file name that is not a path through dx-styles' resolver only | `test/cascade-after.test.ts`; to come: a `package.json` that is not valid JSON or holds no object |
| A base inside an outer layer listed in full (`after: ["vendor.acme"]`), both parse orders, also after Lightning CSS 1.33 | `themes` and `components` of the base keep their order and the downstream ranks above the base, in both parse orders, with and without `@layer vendor;` parsed first, in all three engines; after Lightning CSS 1.33, checked in Chromium only | `test/browser/kits-on-kits.test.ts`; to come: the minified CSS |
| A base's `!important`, in a theme value and in a component rule, and a base's animation with a `forwards` fill, against the declarations of a kit built on it, in both load orders | the base's `!important` wins, also over the downstream's own `!important` and over a more specific one; the animation's end value holds over the downstream's normal declaration and yields to the downstream's own `animation` and to its `!important`; in all three engines | `test/browser/cascade-order.test.ts` |
| The `:dir()` rewrite of an authored key in Vite 8 application and library builds, at the default CSS target and with each fix (a raised `build.cssTarget`, Lightning CSS's `DirSelector` feature excluded, esbuild as the CSS minifier); a kit's prebuilt CSS in a Next.js 16.5.1 build with Turbopack | at the default targets `:dir(rtl)` is rewritten to `:is(:lang(…))`; each fix keeps it | `test/pipeline/rtl-vite.test.ts`, `test/pipeline/next-example.test.ts` |
| A recipe's base, axis and compound-variant rules, through each minifier of the pipeline matrix at both targets | they keep their order | `test/pipeline/matrix.test.ts` |
| Newer CSS in a style (`@starting-style`, anchor positioning, `@position-try`, view-transition rules), with stylis 4.4.0 and 4.3.6 and with `preprocessor: "none"` | `@starting-style` and anchor positioning apply in all of them, and so does a `@position-try` rule in a hand-written file, inside the library's layer and at the top level; with stylis, a `@position-try` key applies and a `:global()` rule for `::view-transition-group()` is kept; with `"none"`, a `@position-try` key is a build error and the browsers drop the view-transition rule; in all three engines, on this version's output before a minifier; a Vite 8 build keeps the names and their case, read from the text; with stylis, recorded output gives the same after each minifier, in all three engines | `test/browser/cascade-newer-css.test.ts`, `test/pipeline/cascade.test.ts`, `test/browser/fit/at-rules.test.ts` |
| The sublayer order after Lightning CSS 1.32.0 through Vite 8.1's `build.cssMinify`, at Vite's default CSS target and at a nesting-capable target | every emitted file that has layered rules declares `tokens`, `themes`, an extra sublayer and `components` in that order, for a library in one file, a library with one file per module and an application; read from the text | `test/pipeline/matrix.test.ts` |
| The sublayer order after Lightning CSS 1.33.0 as a separate step, at both targets | with the full statement first and dotted names, the sublayer order holds in every load order run: `themes` below `components` at both targets, and, at Vite's default target, `tokens` below `themes`, an extra theme sublayer above `themes`, and `utilities` above `tokens` and `components`; statements are split around blocks; in all three engines, on hand-written and recorded CSS; in this version's output, every emitted file that has layered rules declares `tokens`, `themes`, an extra sublayer and `components` in that order at both targets, read from the text | `test/browser/fit/nested-layers.test.ts`, `test/browser/fit/theme-ranges.test.ts`, `test/browser/fit/library-layer.test.ts`; `test/pipeline/matrix.test.ts` for this version's output |
| The sublayer order after esbuild 0.28 through Vite's `cssMinify: "esbuild"`, at both targets | with esbuild 0.28.1 run as a separate step and the full statement first, the sublayer order holds in every load order run: `themes` below `components` at both targets, and, at Vite's default target, `tokens` below `themes`, an extra theme sublayer above `themes`, and `utilities` above `tokens` and `components`; in all three engines, on hand-written and recorded CSS; through Vite's `cssMinify: "esbuild"`, every emitted file of this version's output that has layered rules declares `tokens`, `themes`, an extra sublayer and `components` in that order at both targets, read from the text | `test/browser/fit/nested-layers.test.ts`, `test/browser/fit/theme-ranges.test.ts`, `test/browser/fit/library-layer.test.ts`; `test/pipeline/matrix.test.ts` for the build through Vite |
| The sublayer order after cssnano 10.1.0 as a separate step, at both targets | the sublayer order holds in every emitted file; at the nesting-capable target a nested `reset` stays in `components.reset`; read from the minified text | `test/pipeline/matrix.test.ts`, `test/pipeline/cascade.test.ts` |
| The 1.x `layer` option against dx-styles 1.7.1, for a kit without `$rtl` that uses the calls of 1.7.1 and a free nested layer name, built by WyW's CLI and as a Vite library, with `classNameSlug` set to give 1.7's names | every output file is the same, byte for byte | `test/layer-dx-byte-identity.test.ts` |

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
  them nested. daisyUI 5.5.0 shipped free sibling names whose order the first stylesheet to load decides. Vuetify
  4.4.0 orders its nested layers with a nested statement, as this option orders its sublayers.
- Builds: Angular kits keep framework-free style packages (PrimeNG, Kendo UI for Angular, Taiga UI); kits that share
  one design language across frameworks keep it in one framework-free package (PrimeUIX's `@primeuix/styles` for
  PrimeNG, PrimeReact and PrimeVue; Skeleton's `skeleton-common` for its Svelte and React packages); Kobalte and Ark
  publish components under the `solid` condition, and kits publish Svelte components with svelte-package; Spartan UI
  copies styled source into Analog projects.

## Consequences

- Library CSS: every module declares the library's sublayers in order before its first layered rule, after every
  library layer below the kit when it is built on another. A minifier may rewrite the statement (Lightning CSS splits
  it around blocks) and keeps the order; Lightning CSS, esbuild and cssnano (9 in Nuxt, 10) are tested. clean-css 5
  does not read the statement, and jsdom 26.0 to 27.0 drop a stylesheet that has it. cssnano before 7.0.5 keeps only
  the last of the equal statements in a file, whatever their form, so a file of several modules can lose the order.
- With WyW's `preprocessor: "none"` and `cascade.preprocessor` left at `"stylis"`, the build no longer stops for a
  statement inside a style rule. Its CSS is right for a style without the keys that `"none"` refuses, and those keys
  then reach the minifier or the browser without an error of dx-styles.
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
  nested key, unless its name is `:global(…)`, and any `@font-feature-values` key are build errors, and so are the
  `:global()` keys listed under "At-rule keys that stylis breaks", which WyW would compile to the wrong selector,
  without their condition, to a rule that browsers drop or to CSS that breaks the rules after it; each message names the
  fix, for many of them a `":global()"` block whose keys are whole selectors. Without stylis every other at-rule key is
  a build error. Rules that a style cannot carry in every build go in a hand-written file inside the library's layer,
  and `@keyframes` at the top level, or come from `keyframes()`.
- Applications that layer their own CSS write one statement as the first rule of the first stylesheet they load. Its
  place matters, and a wrong place fails silently, which the diagnostics report in development.
- A kit built on another kit keeps its order over its base's build with `after`, without the application's help. A kit
  meant to be extended publishes `"dx-styles": { "layers": [...] }`, and renaming its layer, or building it on another
  kit, is a breaking change for the kits built on it. A base that moves its CSS into a layer says so in its changelog.
- A library or an application whose CSS sits inside an outer layer keeps that place with a dotted `cascade.layer`.
- The layer name, the sublayers, the published values and the manifest come from the library's build; applications
  cannot rename a library's layers.
- A library that moves its CSS from unlayered rules into a layer now loses to every unlayered rule of the application,
  resets included, so its migration guide starts with the diagnostics' report of unlayered resets. `!important` inverts
  in layers: a layered `!important` wins over an unlayered one, so a library that moves its CSS into a layer reviews
  each one in its CSS. The styling manifest has only those of custom properties in themes (see the record on the styling
  manifest and diagnostics).
- With Tailwind CSS v4, the application's utilities beat every rule of the library, its state rules included. The
  library's `tokens` sublayer comes after Tailwind's `theme` layer, so a library token named in one of Tailwind's theme
  namespaces shadows Tailwind's value of that name; an application overrides a library token in a layer after the
  library's, or unlayered, never in `@theme`, and its own themes go there too. A library inside Tailwind's
  `components` layer (`layer: "components.acme"`) needs no statement when Tailwind's CSS is parsed first and no kit on
  the page is built on it, since Tailwind's own file declares these layers; otherwise the application's statement goes
  first. That placement writes the application's layer name into the library's CSS and its downstreams' statements.
  Readable classes without a prefix that equal Tailwind's utilities, such as `container` or `table`, lose to those
  utilities, so such a library offers a build with prefixed names. Between the page and a shadow tree, tree context
  decides, not layers.
- A library split into several packages keeps one sublayer list per major version, shared by its packages as a
  constant from which every hand-written statement is generated, its chain included, and its hand-written
  `layers.css` holds the full statement. Rules of equal specificity in two of its packages follow load order.
- A build with atomic output emits no layers, as in 1.7; a library that wants layers ships the semantic model.
- Browser support stays as documented for `layer` (Chrome 99, Firefox 97, Safari 15.4). With `preprocessor: "none"`,
  layered rules are nested in style rules and also need CSS nesting (Chrome 112, Firefox 117, Safari 16.5).

## Verification

- The statement stands once in a module, before every layered rule, whichever call kind is first and with every
  preprocessor, from WyW's transform, its CLI, Rollup and Vite; a library in every packaging of the Evidence table
  passes an application that runs cssnano and joins the files; the routing table, the default list and a list with extra
  names; `reset` inside `@media`, inside `&:hover` and under a dotted layer; keyframes outside; every build error with
  its message, the name rules and `sublayers: []` included; `after` in the statement; the `layer` option reproduces 1.7
  output for styles without `$rtl`, in a build whose `classNameSlug` gives 1.7's names.
- `after`: the resolution and every error with its message, run from a kit whose `node_modules` holds packed kits with
  ESM-only `exports`, under npm and pnpm layouts; two kits that list the same independent bases in different orders,
  with a kit built on both; a kit two levels below a base that changed its chain; the statements of a chain, of two
  kits on one base and of a base inside an outer layer.
- Every at-rule key of a style, through the WyW transform, with stylis and without it, each with its output or its
  error, read in a browser.
- Browser tests in Chromium, Firefox and WebKit: the order holds for any load order of two modules, with stylis and
  with `preprocessor: "none"`; the cases of the Evidence table. `cascade-*.test.ts` and `kits-on-kits.test.ts` under
  `test/browser/` run them on this version's output, the other browser tests that the table cites on hand-written and
  recorded CSS. The cases that the table marks "to come" remain.
- Fixture libraries and applications built with Vite: one CSS file and one file per module, code-split chunks,
  Lightning CSS, esbuild and cssnano at two targets, each file that has layered rules first declaring the sublayers in
  order, by its statements and its blocks; the nested-syntax case of the Evidence table; a dotted layer under an
  application statement that names the outer layer; kits built on kits (a chain of three, two kits on one base, a base
  inside an outer layer, a base inside Tailwind's `components`), with and without an application statement; a second
  build in `acme.utilities`, in a package that publishes `["acme"]`, whose module an application loads first, pinned as
  losing; the application's statement in each host of the table.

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
