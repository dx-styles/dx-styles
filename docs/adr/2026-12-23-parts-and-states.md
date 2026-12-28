# Parts, states and variant attributes

Status: Accepted, implemented (2026-12-28). Proposed 2026-12-23.

Amended: 2026-12-23, `$rtl` writes the sides of a style under their flow-relative names, in place of a second rule under
`:dir(rtl)`.

Amended: 2026-12-24, with `defineParts()`, `extendParts()`, states on attributes and on selectors, and `localStates`,
which are now in the repository. The Evidence names their tests. `internal`, `stability`, `deprecated` and `description`
wait for a reader of the styling manifest, and the types check states and values and leave the other rules to the build.
Two states on one attribute conflict only on one part, a state may be the presence of any attribute but an ARIA one, a
state value holds no text that a build changes in a string, and the grammar of a selector state also reads what stands
in brackets and has a list of the pseudo-classes that it takes, without `:dir()`. The rules that compare the classes of
selector states wait for a report that a library asks for. The handles of an extension stand on its value, where this
record had them under `parts`: blocks and extensions then read alike, and a spread joins them. An extension publishes
the parts that it adds apart from those of the block that it lists, where this record had one list, since a recipe of
the extension would write the readable class of the first only. `composeParts()` is not in 2.0.0. Recipes with parts are
in the repository too, with the types of any other recipe, `Recipe` and `SlotRecipe`, where this record had two of their
own. Their `defaultVariants` and compound variants may name only values that `variants` has. The error about two recipes
over one part and `PartClassNames` are not built yet. The handles of recipes are typed: by what the recipe takes, and by
its slots.

Amended: 2026-12-24, with the styling manifest: what its collector compares across files, and what it does not.

Amended: 2026-12-24, with `variantAttributes`, which is in the repository for recipes over parts. The config of a slot
recipe takes a list of parts only, and not `true` or one key. A recipe that does not declare the option is an error of
the call and not of the types. Two recipes that write one attribute on one part are not reported.
Amended: 2026-12-26: what this record says of WyW and `:global()` holds for WyW before 2.9, and a key with
`& :global(<selector>)` builds only in the semantic output without `cascade`.

## Context

Users of a library built with dx-styles who style it with another tool need stable names for the parts of a
component and selectors for their states and variants. dx-styles 1.7 gives each part a hashed class, and a slot
without base styles no class at all (`baseClassNames` maps it to `""`). A state is a string key such as
`"&[data-disabled]"`, written again in every style. Recipe handles are typed as string records, so a misspelled slot
compiles.

What a light-DOM component library needs:

- readable classes for parts (`acme-select__trigger`), also for parts without styles, and the class names that the
  library already publishes;
- states in the forms that components render: present or absent (`[data-highlighted]`, `[disabled]`), with a value
  (`[data-side="top"]`, `[aria-selected="true"]`), native pseudo-classes such as `:hover`, and classes
  (`.is-disabled`);
- states whose attribute is not `data-<state name>`, and a vocabulary kept as plain data;
- parts and states declared by several modules: the optional modules of a component, which may ship their own
  styles, and a kit built on another kit's components;
- part keys given by a union type that another package owns, such as a headless library's anatomy;
- internal elements styled in the same recipe as the public parts, without becoming public, and typed state selectors
  for elements that the library does not publish;
- the values usable from applications that are built with dx-styles too: read from the published package by the
  application's build, and accepted by its TypeScript, also when the library and the application have different
  versions of dx-styles.

Scope. Parts, readable classes, states and variant attributes select elements in the tree that holds the library's
stylesheet: the document, or a shadow root into which the library's built CSS is adopted. They do not cross a shadow
boundary. A custom element that renders its own shadow root publishes `part` names, states of its host (attributes,
classes or custom states, matched from inside as `:host(...)`) and properties scoped to one element, which 2.0 does
not model. A custom state of an element that carries a part class is an ordinary selector state (`:state(checked)`).
`$rtl` follows the direction of an element inside a shadow tree too, which it takes from the host; a host form comes
with host-rooted blocks. Such a kit builds its global CSS (tokens, themes, layers) and any light-DOM components on
2.0; host forms, part names, unprefixed properties scoped to one element, and a per-module stylesheet for shadow roots
are follow-ups.

dx-styles runs in the builds that WyW integrates with (Vite, Rollup, esbuild, webpack, Next.js, the CLI). dx-styles' CI
runs Vite, Next.js with Turbopack and with webpack, and the CLI, and one Rollup build that checks hashed names. The
esbuild integration, and webpack outside Next.js, run the same transform and are not tested; only the Vite integration
and the CLI write the metadata of the styling manifest (the record on the styling manifest and diagnostics). A library
transforms every module that calls dx-styles in its own build; its component files may be published as source. A kit
that ships packages for several frameworks, or whose packager runs no WyW, may keep its style modules in one
framework-free package built by WyW's Vite integration; its framework packages import it and never compile its style
modules themselves. Frameworks whose own compiler owns TypeScript, such as the Angular CLI and ng-packagr, offer no hook
for WyW: a kit built for them keeps its styles in a package built by WyW, and its applications consume the CSS and the
published values. That route ran in an Angular CLI 22.3 application, with one CSS file and with per-component CSS under
`ViewEncapsulation.None`, on 1.7 output with 2.0's layer shape written by a build step; an implementing pull request
adds an Angular fixture that runs it on 2.0 output. An Angular application that authors styles or themes builds with
Analog and `@wyw-in-js/vite`, or stays on the Angular CLI and keeps them in a package of its own workspace built by
WyW's Vite integration; that package's `cascade.layer` (the record on cascade layers) comes after the kit's, or it has
none, and the application lists its CSS in `angular.json` `styles` after the kit's CSS. An Angular application that
copies a kit's styled source builds with Analog. Kits that publish components for the application's compiler
(svelte-package, Solid's `solid` export condition) run WyW's CLI over the style modules that their build emits as
JavaScript.

A kit that publishes through svelte-package, or another tool that emits JavaScript without bundling it, runs WyW's CLI
over the emitted `.js` style modules, with `--source-root`, `--insert-css-requires` and `--out-dir` on the output
folder and `-t -m esnext --output-metadata`, never over `.ts` sources. Until WyW's CLI rewrites modules that emit no
CSS, every dx-styles call sits in a `.ts` style module that also emits CSS. A call in a `.svelte` file, or in a style
module that emits no CSS, stays a run-time call: the page renders unstyled, or with custom-property names that differ
from the CSS. A `defineParts`, `extendParts` or `composeParts` call left in a kit's JavaScript keeps its run-time
values, but applications that read it must evaluate the module, and under `eval.strategy: "static"` they fail. An
application that runs `@wyw-in-js/vite` with its defaults does not repair a published style module that emits no CSS:
its own CSS takes the name that WyW's evaluation gives, while the page runs the call. Once dx-styles' development
warning for run-time calls ships, it reports a styling call that runs untransformed, such as `css()` or `createVar()`,
in development, in the browser console. It never reports a `defineParts`, `extendParts` or `composeParts` call, and in
production nothing reports either kind.

## Decision

### Declaring a component

```ts
// Plain data: states that many components of the library use.
export const acmeStates = {
  hovered: { attribute: "data-hover" }, // presence of a data-* attribute named apart from the state
  disabled: { attribute: "disabled" }, // presence of an HTML boolean attribute
  selected: { attribute: "aria-selected", value: "true" }, // an ARIA attribute takes a value
  open: { attribute: "data-state", value: "open" }, // two states on one attribute, with disjoint values
  closed: { attribute: "data-state", value: "closed" },
  side: ["top", "bottom", "left", "right"], // valued, on data-side
  "focus-ring": { selector: ":focus-visible" }, // a pseudo-class
} as const satisfies StateVocabulary;

// A select declared by one call: a trigger, a popup that is portaled to the end of the document, and items.
export const select = defineParts(
  "acme-select",
  {
    root: { states: ["disabled"] },
    trigger: { states: ["open", "closed", "disabled", "focus-ring"] },
    value: {},
    popup: { states: ["open", "closed", "side"] }, // portaled out of the root
    item: { states: ["selected", "disabled", "hovered"], localStates: { highlighted: true } },
    itemIndicator: {},
  },
  { states: acmeStates },
);
```

- `defineParts(block, parts, options)` declares a block. Its option is `states`, the vocabulary that its parts may use;
  an unknown option is an error. A block without shared states passes no `states`.
- `internal` for a block, and `stability`, `deprecated` (`true`, or a message that names the replacement) and
  `description` for a block, a part or a state, come when a reader of the styling manifest needs them. Until then they
  are unknown keys, so nobody writes one that does nothing. An internal block then says `internal: true` in
  its published `$block`, since another package's extension sees nothing else of it; the other three go into the
  metadata of the build, and the literal stays as it is.
- TypeScript checks the states that a part lists and the values that a handle has. An unknown option in a literal is a
  type error, and so is an unknown key that stands alone in a part or an entry; beside a known key, or in an options
  object passed by name, the build reports it. The build also has the rules for names, classes, attributes and values.
  Types that repeat all of them took almost five times the instantiations in a run over 90 blocks of ten parts, for
  errors that the build gives too.
- A vocabulary entry is one of: `true`, the presence of `data-<kebab name>`; a list of values, a valued state on
  `data-<kebab name>`; `{ selector }`, a selector state; `{ attribute }`, the presence of a named attribute;
  `{ attribute?, value }`, the attribute with that value; `{ attribute?, values }`, a valued state on a named attribute.
  An empty object is an error, and so is an unknown key; both messages name the known forms or keys. A vocabulary is
  plain data, so a package can hold it without depending on dx-styles (then without `satisfies StateVocabulary`);
  `defineParts` checks it, also the states that no part of the block lists.
- Presence is for any attribute but an ARIA one, which is present when it is false (`aria-selected="false"` is what tabs
  and options render): `{ attribute: "aria-expanded" }` without a value is an error that asks for a value or for
  `{ selector: "[aria-expanded]" }`. This record first allowed only `data-*` attributes and the boolean attributes of
  HTML, from a list in the code. That list refused what a custom element reflects, such as `opened`, and needed an
  update with each new HTML attribute. A component renders `data-x="false"` for a false value in common frameworks,
  which `[data-x]` matches too, and `draggable` and `contenteditable` take `"false"`: the documentation says to leave
  the attribute out, or to give the state a value.
- A selector state is one compound of pseudo-classes, attribute selectors and classes: no comma, whitespace, combinator,
  type selector or id at its top level, and no pseudo-element, `&` or `:host` anywhere. What a state value may not hold
  is an error in a quoted string too, for the reasons that the rule for values below gives. A comment is an error, since
  stylis 4.3 also drops the space after one. `::x`, and the single-colon `:before`, `:after`, `:first-line` and
  `:first-letter` of CSS 2, are pseudo-elements at any depth. An attribute selector is `[name]` or `[name="value"]`,
  with any operator of CSS, and with `i` after the value; a value that is a name needs no quotes. The flag `s` is an
  error: Chromium does not know it, and Lightning CSS joins its rule with others, which Chromium then drops too. The
  brackets of `:is()`, `:where()`, `:not()` and `:has()` hold a list of whole selectors with their combinators, so
  compound conditions go there: `{ selector: ":is(:disabled, [disabled], [aria-disabled=true])" }`. Only an item of
  `:has()` starts with a combinator, and no `:has()` stands in another, which CSS forbids. This record first left the
  brackets free; then `:not(.a >)` passes, a browser drops its rule and Lightning CSS stops at it.
- The grammar takes the pseudo-classes of a list in the code. They describe the state or the place of an element,
  Chromium, Firefox and WebKit know them, and no build is known to change what their rules match. The alternative was to
  take every name and to refuse those that are wrong after a build. Such a list has to be complete before the first
  release that has it, since refusing one more name later breaks libraries, and a misspelled name passes. One more name
  in the list of those that are taken breaks nobody. So a new pseudo-class of CSS needs a new version of dx-styles before
  a block can publish it; a key of `css()` takes it at once. Not in the list:
  - `:read-only` and `:read-write`. The prefixer of WyW, which is on by default, copies the rule with a `-moz-` name and
    moves both to the end of the style, where they win over a state that is written after them.
  - `:placeholder-shown`, which Autoprefixer copies as `:-moz-placeholder`. Firefox before 156 knows that name and
    matches nothing with it, so the copy of `:not(:placeholder-shown)` matches an empty field.
  - `:any-link` and `:fullscreen`, which Autoprefixer copies with a vendor prefix. In `:is()` and `:where()` a browser
    skips a name that it does not know, so the copy of `:not(:is(:fullscreen, .x))` matches an element in fullscreen. On
    their own both are right, so a later version can take them there. The copy of `:autofill` matches what `:autofill`
    does.
  - A name with a vendor prefix. Autoprefixer takes a rule for outdated if a rule with the standard name follows it: a
    Next.js build with webpack drops `is` of `:is(:autofill, :-webkit-autofill)`.
  - `:dir()`, which a default Vite 8 production build turns into a list of languages, in the application, where the
    library that publishes the state cannot stop it. `$rtl` and the keys of `css()` cover it.
  - `:lang()`, whose lists Chromium does not know, and `of S` in `:nth-child()`, until a library needs them.
  - `:global` and `:local`, which CSS Modules read, and the pseudo-elements with one colon.
- A selector that holds `[object Object]` or the class `undefined` is an error with a text of its own. TypeScript takes
  both in a template string. A class of a CSS module is `undefined` in the build, and the block would publish it.
- `test/selector-states.json` holds accepted and refused selector states, with the strings that each accepted one gives.
  It binds the build, the functions without the plugin and the test helpers. TypeScript takes any string. A reader of
  published values takes a selector as it is: a later version may have built it, with a longer list.
- Nothing compares the classes of selector states: such a class should equal no part class and no theme name, and no two
  states of one block should use one class outside `:not()`. The manifest's collector sees them all and can report them
  later, when a library asks for it; an error would break builds that work.
- A valued attribute whose absence means one value is a selector state too:
  `{ selector: ':is(:not([data-density]), [data-density="comfortable"])' }`.
- A state value is a non-empty string with no double quote, backslash, `&`, `{`, `/*`, `</`, control character or line
  terminator, and no `:` or `@` before a letter, `-` or `:`; it has no space at either end and no leading `$`, and is
  never `any` or `__proto__`, which an object literal cannot hold as a key of its own. Also in a string, stylis 4.3
  replaces an `&` inside `:not()`, stylis copies and moves a rule with `::placeholder` or `:read-only`, Autoprefixer
  copies one with `:placeholder-shown`, WyW drops a rule with `:global(`, and its loader for Turbopack ends a selector at
  a `{`. Vite 8 writes an empty style sheet for an `@charset` in a string and stops at an `@import` or an open comment
  there, and a style sheet that Astro writes into the page ends at a `</style>`. A value keeps its case and is always
  written double-quoted, so it never needs escaping in a selector (`aria-level="2"`, `data-kind="ComboBox"`). Names such
  as `constructor` and `toString` are ordinary values, part keys and state names.
- The class of a part is derived by default, and declarable per part. Without `className`, the root's class is the
  block name and another part's is `<block>__<kebab key>` (`itemIndicator` → `acme-select__item-indicator`, by the
  kebab rule of the record on custom property contracts). With `className`, the part takes that class:
  `{ className: "AcmeSelect-trigger" }`. Every produced class is one CSS identifier that needs no escaping, is never
  the shape of a generated atom class, and is unique in its block and its extensions, compared ASCII
  case-insensitively, as class selectors match in quirks mode.
- Part keys match `^[a-z][a-zA-Z0-9]*$`; state names, and the variant axes of recipes that declare variant attributes,
  match that or `^[a-z][a-z0-9-]*$`; no key has two capitals followed by a lowercase letter (`linkUrlColor`, not
  `linkURLColor`).
- A block need not have a `root` part; nothing is made up for a missing one.
- `localStates` declares states of one part, in the forms of the vocabulary (`data-highlighted` on an item). Local state
  names belong to their part: two parts may each declare a local state of one name, a local state may not have the name
  of a state that its part lists, and its attribute is compared with the states that its part lists and with that part's
  other local states, never with another part's. So the root and the options of a select may each have a `disabled` on a
  class of its own, and two parts may each declare a local state on `.is-current`. The alternative was one shared state
  on `:is()` of both classes. Such a state cannot have a list of values, and a reader of an earlier version would refuse
  the field if it came later.
- An internal block gives typed state selectors to elements that the library does not publish, and stays out of the
  manifest.

### Blocks extended by other modules

```ts
// An editor whose optional modules add parts and states.
export const editor = defineParts(
  "acme-editor",
  {
    root: { states: ["disabled", "focus-ring"] },
    toolbar: {},
    content: { states: ["disabled"] },
  },
  { states: acmeStates },
);

// The mentions module defines a state and places it on a part of the editor and on its own parts.
export const editorMentions = extendParts(
  editor,
  {
    content: { states: ["suggesting"] },
    mentionList: { states: ["side"] },
    mention: { states: ["selected"] },
  },
  { states: { suggesting: true } },
);

// The tables module uses the states of the vocabulary.
export const editorTables = extendParts(editor, {
  table: { localStates: { layout: ["fixed", "auto"] } },
  tableCell: { localStates: { header: true } },
  columnResizer: { states: ["hovered", "focus-ring"] },
});

// An internal block: typed state handles for elements that the library does not publish.
// `internal` is not built yet.
export const editorInternals = defineParts(
  "acme-editor-internals",
  { dropCursor: { states: ["side"] } },
  { states: acmeStates, internal: true },
);

// Part keys given by an anatomy that another package owns.
export const tree = defineParts(
  "acme-tree",
  {
    root: {},
    item: { states: ["selected", "disabled"], localStates: { leaf: true } },
    toggle: {},
    label: {},
  } satisfies Record<TreeAnatomyPart, PartSpec<keyof typeof acmeStates & string>>,
  { states: acmeStates },
);

// A kit built on acme extends acme's published select. The part keys and state names it adds carry its own prefix, so
// a part or state that a later minor of acme adds does not meet them, and its new parts declare classes in its own
// namespace. Its state on a standard ARIA attribute of a base part is a selector state, so a later state of the base
// on that attribute does not clash with it.
export const northwindSelect = extendParts(
  select,
  {
    trigger: { states: ["northwindLoading"] },
    northwindBadge: { className: "northwind-select__badge" }, // the number of selected options
  },
  { states: { northwindLoading: { selector: '[aria-busy="true"]' } } },
);
```

- `extendParts(base, parts, options)` adds parts to a block and places states on its parts. Its option is `states`, the
  states it defines; an unknown one is an error. Its base is a block as `defineParts()` gives it, whole: an extension,
  also one spread into the block, a block without one of its parts, and a listed part whose handle has other states than
  the block declares, as one taken from an extension, are errors.
- The rules hold for any library. One declaration per part key, and `root` only in `defineParts`. One definition per
  state name in a block: a repeat that gives the same selectors merges, and descriptive fields conflict only when both
  are given and differ. Two states of one part on one attribute are an error unless both give explicit values and their
  values are disjoint. The rule reads one part, not the whole vocabulary: otherwise a state that `acme` adds to its
  vocabulary would break a kit that uses the same attribute on another part. This is looser than the rule that this
  record first had, and it may still change before 2.0.0. Produced classes are unique, and no theme name equals one. The
  states placed on a part form a union, so two modules may place one state on one part. An extension that lists a part
  of its block places states and local states there, and sets no `className`, `description`, `stability` or `deprecated`
  on it.
- A state that the block has is listed, not defined again. An equal definition merges, and the extension does not
  publish it: a block may add a state that an extension has already, and that build goes on. The block's definition
  counts, also where states of one part are compared.
- The rules run within each call, with and without the build plugin. Across files the manifest collector reports a part
  with two classes, a class on two parts of a block, a state of a part in two ways, and two states of a part that one
  value of an attribute may match. TypeScript reports an entry of a wrong type, an unknown key that stands alone in an
  entry, and a state that a part may not use, local ones included; the other rules are build errors, an empty entry or
  list and `value` beside `values` among them.
- The manifest joins the block and its extensions of one build into one entry, and does not record which module declares
  a part or places a state.
- An extension sees the block's vocabulary and its own states, and has a handle for each part that it lists, with the
  states that the block and the extension put there. The block alone and other extensions do not see an extension's
  states.
- An extension of a block that another package declares prefixes the part keys and the state names it adds, and gives
  the parts it adds classes in its own namespace. The class keeps the classes apart, not the keys: the prefix is what
  keeps a part or state that the base adds later from meeting the extension's (see Consequences). Without `className` a
  new part has the class that `defineParts()` would give it, in the namespace of the block, and nothing reports it:
  modules of one library leave `className` out on purpose, and the literal of a block does not say which package it is
  from.
- TypeScript reports one failing argument per call, so a parts error hides a vocabulary error in the same call until
  it is fixed.

This record first had more in 2.0. What can come in a minor, and what brings it:

- `composeParts(block, ...extensions)` with the types `ComposeParts` and `Composition`, when an application or a package
  joins several extensions and wants their conflicts reported. Until then `{ ...select, ...northwindSelect }` joins a
  block with one extension; of two extensions that list one part, the last one wins, and nothing compares them.
- An extension as a base, when a module extends the parts of another module. Until then a style writes the selector of
  such a state.
- The option `name`, a label for messages, with `composeParts()` or the manifest's collector, which read it.
- A build warning for a new part without `className` on a block of another package, once the build knows the package.
- `PartClassNames`, with the components that take one class per part.
- Types that reject a `className` on a part of the block, which the build reports, and names for the options of
  `extendParts()` and for the specs that it takes, when a declaration has to write them.

### Using

A part handle is plain data whose selectors are strings:

```ts
select.trigger.className; // "acme-select__trigger"
select.trigger.is.open; // '&[data-state="open"]'
select.trigger.not.disabled; // "&:not([disabled])"
select.trigger.is["focus-ring"]; // "&:focus-visible"
select.item.when.selected; // '.acme-select__item[aria-selected="true"]'
select.item.is.highlighted; // "&[data-highlighted]"
select.popup.is.side.top; // '&[data-side="top"]'
select.popup.is.side.any; // '&:is([data-side="top"], [data-side="bottom"], [data-side="left"], [data-side="right"])'
editorMentions.content.is.suggesting; // "&[data-suggesting]"
northwindSelect.trigger.is.open; // '&[data-state="open"]', copied from the block
northwindSelect.northwindBadge.className; // "northwind-select__badge"
```

- `is.x` is `&` followed by a condition, `not.x` is `&:not(` and the condition and `)`, and `when.x` is the part's
  selector followed by the condition. The condition is `[a]` for presence, `[a="v"]` for a value, a selector state's
  selector as declared, and for `.any` the list of the declared values: `:is([a="v1"], [a="v2"], …)`. So `.any` is
  right for ARIA attributes that render `"none"` or `"false"`, and no presence selector exists where a value is
  declared. Each string is one compound selector, so it goes inside `:where()`, `:is()` and `:not()`, and a
  pseudo-element may follow it.
- States combine by nesting and joining the strings:

  ```ts
  slotRecipe({
    parts: select,
    base: {
      // &[data-state="open"]:not([disabled]), & being the trigger's hashed class
      trigger: { [select.trigger.is.open]: { [select.trigger.not.disabled]: { borderColor: "currentColor" } } },
      // the popup carries its own state: no prefix of the trigger or the root reaches a portaled element
      popup: { [select.popup.is.closed]: { display: "none" } },
      // a pseudo-element follows the handle string
      item: { [`${select.item.is.selected}::after`]: { content: '"✓"' } },
    },
  });
  ```

  String methods on handle strings are not statically analyzable: WyW 2.7.2 and 2.8.0 evaluate only `Math.round`,
  `toLowerCase` and `toUpperCase` among member calls, so a `.slice()` makes the default `hybrid` strategy evaluate the
  module in Node and makes `static` fail.
- `when` gives a descendant prefix, so `${select.root.when.disabled} &` also matches the parts of a block nested in
  the root. A library that nests a block in itself writes a child combinator where that matters. Below a key of a
  `":global()"` block, such a prefix is a build error under the `cascade` option with stylis and in the atomic output,
  because its `&` does not stand first; there the whole selector is a key of the block (see the record on cascade
  layers). A popup portaled out of the root is not inside it: no prefix of the root or the trigger reaches it, so the
  popup is a part with its own states (`select.popup.is.closed`).
- Parts are elements. A pseudo-element (`::before`, `::placeholder`, `::backdrop`, `::picker(select)`, a range thumb,
  `::scroll-marker`, …) is styled from its originating part: the part's handle, then the pseudo-element
  (`${part.is.open}::backdrop`). A pseudo-element's own state is a pseudo-class written after it, where the browser
  accepts one there. Pseudo-elements have no handle and no manifest entry. A native customizable select styles its popup
  from its root part: with `open: { selector: ":open" }`, the key is `${nativeSelect.root.is.open}::picker(select)`.
- `$rtl` writes the physical sides of a style under their flow-relative names, in the same rule and in the same order:
  `left` as `inset-inline-start`, `marginRight` as `margin-inline-end`, `paddingLeft` as `padding-inline-start`,
  `textAlign: "left"` as `text-align: start`. 1.7 wrote a second rule under `:dir(rtl)` that set the other side and
  reset the first, and that rule had a place and a weight of its own, so that in right-to-left it beat shorthands, states
  and at-rule keys that win in left-to-right. With one rule there is no order to keep. The sides follow the `direction`
  property of the element: `dir`, `dir="auto"`, the host of a shadow tree, or a class that sets `direction`. In
  horizontal writing on an element that is left-to-right the values are those of 1.7.

  One thing moves: a top or a bottom padding or margin after a side of its family is written before it. cssnano before
  9, in the CSS minimizers of webpack and Next.js, joins `padding: 8px` and a later `padding-top` into one shorthand at
  the place of the latter, behind a `padding-inline-start` between them, which then loses. The two never set one side in
  horizontal writing, so the order means nothing to a browser. Nothing moves over an entry that sets the top or the
  bottom of the family too, such as an `@media` key with `padding`. csso, which no host here runs by default, also moves
  a shorthand of one class over a side of another. No order in a style prevents that: the guide says to turn its
  `restructure` option off. Nothing moves among atoms, where each declaration is a rule of its own; in the rules of a
  `":global()"` block it does.

  In vertical writing the inline start is the top or the bottom, in both directions. A style that sets a vertical
  `writing-mode` at any of its levels and a side under `$rtl` at any other is therefore a build error, and so is a
  recipe whose parts can meet that way; the message names the two ways out: `$noflip: true` around the sides, with those
  for right-to-left under `&:dir(rtl)`, or the logical property. A `direction` of `ltr` or `rtl` beside a side or
  `textAlign` is a build error for the same reason: a side would follow that direction, in left-to-right too, where 1.7
  followed the page. So is a padding of `::first-letter`, where Chromium does not read the flow-relative names. A
  `writing-mode` or a `direction` from a token or a variable is the same error, whatever the token holds by default: a
  build that let it pass would give a wrong side in silence when a theme turns the text, and for a token that never does
  the logical property is a short way out. One that another class, another slot or an ancestor sets is out of the
  build's sight. So is a rule without `$rtl` for the same element, a class or a reset for its tag: its physical side
  stays in right-to-left next to the side of `$rtl`, which replaced it in 1.7.

  Three keys keep the sides that the author wrote: `&:dir(rtl)`, `&:dir(rtl)` right before a pseudo-element
  (`&:dir(rtl)::before`), and `:dir(rtl) &`. In a `":global()"` block of a style with `$rtl`, `:dir(rtl) &` is read as
  `&:dir(rtl)`, except under `$noflip: true`, since WyW drops the text before `&` there; and below a
  `& :global(<selector>)` key, under `$rtl` or `$noflip`, `&:dir(rtl)` is written on the styled element, since WyW
  drops the selectors nested there.

  In the atomic output a side that `$rtl` writes counts as the left or the right one, so it builds next to `top`. Its
  atom has the key of the physical side, so in left-to-right `cx` and later variants replace a side as before. A
  recipe that sets a pair of sides with `$rtl` in one place and without it in another is a build error, because in
  right-to-left an atom would have to keep both.

  The logical sides are in Chrome and Edge from 87, Safari from 14.1 and Firefox from 63. For older targets Lightning
  CSS writes them as `left` and `right` under a list of languages (`.x:not(:is(:lang(ar), …))`), the insets below Chrome
  and Edge 87 or Safari 14.1, margins and paddings below Chrome 69, Edge 79 or Safari 12.1, `text-align` below Edge 79:
  the side follows the language, and the rule weighs one class more, so that in left-to-right too a later class loses to
  it, and a shorthand of the same style in an at-rule key or a variant. The default builds of Vite 8, Next.js 16 and
  Rsbuild 2 keep the names. Rspack 2 without Rsbuild rewrites all of them and `text-align` in its default production
  build, Next.js 15 with Turbopack all of them, Rsbuild 1 the insets, and Vite 8 the insets with a `build.target` of
  `es2020` or `es2021` and all of them with an older one. postcss-preset-env from version 8 at its default browsers
  writes the sides for left-to-right only. A browserslist with newer browsers keeps the names; Vite does not read one
  and needs a `build.cssTarget`, in the build of a kit too, whose CSS stays rewritten.

  An authored `:dir(rtl)` needs newer browsers.
  Browsers have `:dir()` from Chrome 120, Edge 120, Opera 106, Samsung Internet 25, Firefox 49 and Safari 16.4, and no
  Internet Explorer has it. A build whose CSS targets include an older browser rewrites `:dir()` into `:lang()` through
  Lightning CSS, which then follows the language, not the direction (in Firefox 162 an element at the top of a shadow
  tree does not match the language that only an ancestor of its host declares): Vite 8's default production build, and
  `vite dev` with `css.transformer: "lightningcss"`; Next.js 16.5's default Turbopack build, for the stylesheets that
  the application imports, a kit's CSS among them; Rsbuild 2.3's defaults, in build and dev; Parcel 2.16 under a
  browserslist such as `defaults`. Next.js's webpack build (unless `experimental.useLightningcss` is on), Parcel without
  a browserslist and Tailwind CSS v4's own pass keep `:dir()`; so does WyW's own output in a Next.js Turbopack build,
  only because WyW wraps each selector in `:global()`, inside which Lightning CSS does not look. Each host has a switch
  that keeps `:dir()`: in Vite, a `build.cssTarget` without such browsers or
  `css.lightningcss.exclude: Features.DirSelector`; in Next.js, Rsbuild and Parcel, a browserslist without them, or
  Next.js's `experimental.lightningCssFeatures: { exclude: ["dir-selector"] }` and Rsbuild's
  `tools.lightningcssLoader: { exclude: { dirSelector: true } }`. For a kit author the host matters twice: in the kit's
  own build, whose published CSS keeps a rewrite that its applications cannot undo, and in every application that
  imports the kit's CSS.
- `$rtl` and logical properties also serve kits that switch to right-to-left by a class that sets `direction`, or by
  `direction` alone. For what `$rtl` does not write, such a kit uses its condition as a declared selector state
  (`{ selector: ":is(.acme-rtl, .acme-rtl *, [dir=rtl], [dir=rtl] *)" }`); raw keys (`":where(.acme-rtl) &"`, or
  `"&:where(:dir(rtl))"` for a weight of (0,1,0)); or a direction-sign custom property set by global themes on mutually
  exclusive selectors (`[dir=ltr]` and `[dir=rtl]`, or `:dir()` for `dir=auto`). A pseudo-element follows the handle
  string (`${part.is.rtl}::before`), never `is.rtl` nested in an `&::before` object.
- Each module exports its extension, and an application styles a module's parts through that export and the other parts
  through the block's. An application that wants one object with the parts of a block and of one extension spreads both:
  `{ ...select, ...northwindSelect }`.

TypeScript rejects a state that a part does not have, a value that a state does not have, a state that only an extension
adds on the block's own handle, and a part that an extension does not list. Keys, classes, attributes and values outside
the rules above are build errors. A build warning for a raw key that selects the attribute of a known state that the
part does not declare may come later.

### Recipes

`slotRecipe({ parts: select, base: {…} })` puts the readable class before the hashed classes of every part that its
block declares, also parts without styles. `recipe({ part })` takes any part, of a block or of an extension, and puts
that part's readable class first. `parts` takes the block alone: an extension, or a spread of a block and another
object, is an error. A slot recipe of an extension can come later: it gives the block's parts hashed classes only, which
is why `$extension` holds the parts that the extension adds apart from those of the block. Two recipes should not both
put one part's readable class. Two ways avoid it: a local state of that part, or an axis of the slot recipe that targets
it. Nothing reports it.

A slot recipe with parts may also list private slots: internal elements that get hashed classes only, no readable class
and no manifest entry. A private slot may not have the name of a part. Base styles, variants and compound variants may
span parts and private slots:

```ts
slotRecipe({ parts: select, slots: ["scrollFade"], base: {…}, variants: {…} });
```

`minifyClassNames` never shortens readable classes; the atomic output keeps them as plain class tokens, and a declared
class may not take the atom class shape. The hashed classes stay, and a 1.7 runtime reads a 2.0 recipe definition,
since the readable classes are prepended to its class strings.

A recipe with parts checks its own choices: a default or a compound variant with a value that `variants` does not have
is an error. `true` and `false` need only one of the two in the axis. Other recipes keep the behavior of 1.x, which adds
no class and reports nothing.

Without the build plugin, a recipe with parts registers the readable classes as known classes with no style, as a style
handle's class is. So in tests `css()` composes a recipe's part with more styles and `resolveStyle` returns the part's
style. A readable class that no recipe has registered is an error of `css()`, as any class it does not know, and in a
build it always is: a component joins it with `cx()`. A part handle in the place of a style, nested ones included, is an
error everywhere. A style handle of a recipe with parts brings the readable class to the element that it styles. In a
build a recipe's result never reaches `css()`, because a recipe is not callable while the build evaluates. Without the
build plugin (tests, server rendering) the functions return the same readable part classes, handle strings, contract
property names and named theme classes as the build. Hashed names differ from the build's, because these functions hash
their arguments, and `createVar()` numbers its properties. The test helpers return what the runtime returns.

Rules of one recipe that apply to one element compete as CSS rules do: importance first, then layer (a nested `@layer`
block ranks below the recipe's other rules), then specificity. Where those tie, the later node wins: the base, then
the axes of `variants` in source order, then the matching compound variants in array order; a slot recipe follows the
same order slot by slot. dx-styles promises no order between equally specific rules of two recipes, of a recipe and a
`css()` style, or of two modules: the stylesheet order decides, and it depends on the bundler, on code splitting and on
the application's imports. An extension's recipe and the block's recipe meet on the block's parts with no order between
their equally specific rules, so an extension keys its rules on its own states.

Recipe rules key on hashed classes and never read variant attributes. A recipe styles markup that carries the classes
a recipe call returns.

### Variant attributes

`variantAttributes(recipe, selection)` returns data attributes that describe a recipe's selection, for tools and for
applications' own styles: `{ "data-size": "small", "data-full-width": "" }`. A recipe with parts declares that its
components write them:

```ts
const selectRecipe = slotRecipe({
  parts: select,
  variants: { size: { small: {…}, large: {…} } },
  variantAttributes: ["root", "popup"], // the portaled popup carries them too
});
variantAttributes(selectRecipe, { size: "large" }); // { "data-size": "large" }, spread on the root and on the popup
```

- A slot recipe lists the parts that carry the attributes, never a private slot, and in `recipe({ part })` the option is
  `true`. A recipe without parts cannot declare it. Left out, the option is off, and `variantAttributes()` on such a
  recipe is an error that says to add it. The function takes a recipe of another copy of dx-styles too, so the types do
  not mark a recipe that declares: they would refuse the recipes of a kit that was built before the mark.
- Each axis writes `data-` and the axis in kebab case, with the selected value or the default. An axis whose values are
  `"true"` and `"false"` (or one of them) is boolean: present (`""`) or absent. Any other axis writes its value, so a
  tri-state `checked` axis gives `data-checked="false"` rather than no attribute.
- The recipe's definition carries what the build computed for each value,
  `"variantAttributes": { "size": { "small": { "data-size": "small" } } }`, and the function copies it. So an older 2.x
  runtime writes what a newer library declared, whatever form a later version gives an axis. A runtime of 1.7 ignores the
  field. A recipe that does not declare the option keeps its definition, and a page that does not call the function does
  not load it.
- An axis is read as a state is, with the rules for its name and its values. An axis whose attribute is a state attribute
  of a part that carries the attributes, and two axes with one attribute, fail the build. A state on a selector that
  holds the attribute counts too, at any place in it: `:is([data-size="sm"])` is about the element of the part, and the
  other element of `:has([data-size="sm"])` may be a part that carries the attributes of the same recipe, which would
  switch the state. A later release may let some of these pass, and could not add an error. The build of a recipe knows
  the states of the parts that it was given. A state that an extension in another module adds is found by the collector
  of the styling manifest.
- Two recipes over one part may write one attribute there, and nothing reports it: the build of one does not know the
  other, and an error of the collector would refuse kits whose elements have the classes of only one of them. An element
  with the classes of both has one value of the attribute, so the guide says to declare it in one recipe, or to rename
  the axis.
- In the styling manifest each value has the selector that a reader copies: `[data-size="small"]`, and for a boolean axis
  `[data-full-width]` and `:not([data-full-width])`. An axis without a default gives no attribute and no class where
  nothing is chosen, and there `:not([data-full-width])` matches. So the `false` of such an axis has no selector. A
  selector may be added in a later release, and not taken back.
- Selections are strings, plus booleans for axes with `"true"` or `"false"` values. A string that an axis does not
  declare selects no class and writes no attribute. So does `null`, and on a boolean axis the selector of `false`, the
  absence of the attribute, matches it; the types report `null`, and the guide names the case. Objects and arrays are
  reserved for a later form of values per breakpoint: they are type errors, and select nothing at run time.
- Across two kits, the later kit's layer wins over the base recipe's whole precedence for normal declarations; a
  base's `!important` beats them (see "A kit built on another kit" in the record on cascade layers). To rank later, a
  kit built on another builds with `cascade.after` naming the layers of the kits it is built on, which each publishes
  in its `package.json`, and lists those kits as peer dependencies (the record on cascade layers). A kit meant to be
  extended declares variant attributes, the one stable selector of its variants for the kits built on it; attribute
  clashes across packages are not checked.
- An attribute is public API: each part that carries it is a promise. A first value other than `true` and `false`
  changes the attribute and the selectors of an axis, so it breaks applications as a new name does. The guide says so,
  and that a style of the library itself is a variant and needs no attribute.

### Published values

`defineParts` and `extendParts` are WyW tags. In a library's build their calls become plain object literals, so an
application's build reads them from `node_modules` statically, without running the library; without the plugin (tests,
server rendering) they are plain functions that return equal data and throw the same errors. The vocabulary is plain
data and needs no tag; it is an option of `defineParts` rather than closed over by a factory, because WyW recognizes
tags by their import.

- The literals have string keys only, and no call: no `Object.freeze` and no symbol key, either of which makes a
  static build fail and a default build run the library in Node. `readonly` types carry the immutability.
- A block carries its metadata under `$block` (`version`, `name`, the vocabulary and the part specs as declared, without
  the fields that are `undefined`, which a static build cannot read; later `internal: true` when it is given), an
  extension under `$extension`: `version`, `block`, the `states` that the block does not have, and the specs as
  declared, in `parts` those of the parts it adds and in `blockParts` those of the block's parts that it lists. A part
  handle has `kind: "dx-styles/part"` and `version` next to `block`, `key`, `className`, `selector`, `is`, `not` and
  `when`. Part keys start with a lowercase letter, so no part takes a `$` key.
- Readers (`extendParts`, recipes with parts) copy the strings that a published handle carries and never rebuild them;
  they build only the strings that their own declaration adds. They look up published records by own properties only, as
  the runtime and the test helpers do, so a part key, state name or value such as `constructor` or `toString` reads
  right.
- A reader looks at the fields of the block, and of a part or a state only when the call uses it. There it stops at a
  `kind`, a field, a form of a state or of a part's declaration, or a `version` that it does not know. A `$` key beside
  `$block` counts as a field of the block, since only dx-styles writes one. The message names the value and says that
  another version of dx-styles built it, and the ways out: update dx-styles, or build both packages with one version. It
  passes over `internal`, which a later minor writes.
- Of a state that is published, a reader checks the form: the keys of the entry and their types. It takes the texts, a
  selector, a value, an attribute and the name, as they are. The version that built the block has checked them, and the
  rules may differ from the reader's: the list of pseudo-classes grows, and a rule may become stricter for new
  declarations. Checking them again would refuse a state on a pseudo-class that a kit's older dx-styles does not know,
  although the kit copies the selector. So a later version that reads a text in another way gives it another form.
- `version` stays `1` through 2.x, and a minor writes a new field or form into a literal only when a declaration uses
  it. An application on 2.y reads values built with 2.x when x ≤ y, and also when x > y unless it uses a part or a state
  with a field or form added after 2.y. An application that only puts handle strings into its own styles runs no reader.
- A library's styling entry, and a package that re-exports it, use named exports (`export { select } from …`): the
  static reader of WyW 2.7.2, the oldest version that dx-styles supports, does not follow `export *`.
- The types are structural, with string brand keys, and exported from the package's root entry. Public functions return
  a few stable aliases (`Block`, `Extension`, `Part`, `Recipe`, `SlotRecipe` and the types they name, such as the
  `VariantDefinitions` of a recipe that takes a `RecipeConfig`), so a library's declaration emit names only them
  (`import("dx-styles").Block<…>`); `PartClassNames`, `PartSpec`, `PartSpecs`, `StateEntry` and `StateVocabulary` serve
  annotations and inputs. Their names, type parameters and meaning are frozen for 2.x; a minor may add only a trailing
  parameter with a default. The same holds for `StyleHandle`, `RecipeStyleHandles`, `SlotRecipeStyleHandles`,
  `VariantDefinitions` and `SlotVariantDefinitions`. An application whose copy of dx-styles has another version accepts
  the library's blocks, extensions, recipes and handles. A package whose declarations name these types depends
  on dx-styles; one that only re-exports with `export { … } from` does not. An extension of another package's block has
  an inferred type or one that writes the block out: `Extension<typeof select, …>` takes the states of the version of
  the base that an application has, and the published object holds those of the version it was built with.

`type PartClassNames<P>` types a `classNames` prop from a block's parts, for components that take one class per
part, and leaves out the `$` metadata keys.

## Alternatives

- **Parts as attributes only** (`data-scope`, `data-part`). A class is every part's identity: tools take class names,
  applications pass classes in `className`, and a class selector has specificity (0,1,0). A library may still write a
  hook attribute on its elements as a second hook.
- **One fixed class format.** Kits already publish classes in different formats (`MuiButton-root`,
  `mantine-Button-root`, `react-aria-Button`, `block__element`), and a format option would still leave per-part
  exceptions. A derived default with a declared class per part keeps every format; a block-level template can come
  later as sugar that expands into `className`. An attribute-only part without a class, and a build-time function for
  class names, which cannot sit in a plain published literal, were rejected.
- **One declaration and one recipe per block.** A module that adds parts to a block, or a kit built on another kit,
  would have to edit the block's declaration or declare a block of its own.
- **States defined only in a block's vocabulary.** A module that adds a state would have to edit the block's
  declaration.
- **One writer per state, always.** Two modules that place one state on one part do not conflict in CSS.
- **A factory that closes over the vocabulary, or a tag for the vocabulary.** A factory's function is not a WyW tag,
  so published values would stay calls that an application's build can only evaluate by running the library; a
  vocabulary is static data and needs no tag.
- **Presence for ARIA attributes too.** Silently wrong, since components render them as `"false"`.
- **A class entry form for states** (`{ class: "is-open" }`). Classes in selector states give the same strings
  (`&.is-open`, `&:not(.is-open)`) and the same specificity with no new form. A shorthand may come later, published as
  a selector state.
- **A pseudo-element as a part.** Its condition must go before `::`, so it breaks the shape of every handle string, it
  has no use for `when`, and it takes no class.
- **A bare-condition field on handles.** The combining forms cover it, and a field added later would sit on every
  handle of every later build.
- **Brands under `unique symbol` keys.** Two copies of the package with different versions reject each other's
  values, which exact version pins and applications on another major produce, and a declaration cannot name a copy of
  a block made with a spread.
- **Frozen literals.** Any `Object.freeze` call in the published module stops static reading.
- **Alias classes per part.** Permanent surface (a manifest field, a minifier exemption, collision checks) for what a
  library can do in its own styles: during a deprecation period it emits a renamed part's old class next to the new
  one. A declared class is the part's only class.
- **`$rtl` as a mirrored rule at the weight of its key** (`.x:where(:dir(rtl))`, after the rule that it mirrors). It
  keeps three things that logical names lose: a class without `$rtl` under one with it is reset in right-to-left, sides
  stay sides in vertical writing and under a `direction`, and at older build targets left-to-right does not change. But
  the mirrored rule still has to win over the right rules and lose to the others. In 26,049 builds of random styles
  without authored right-to-left keys, whose computed values in right-to-left were compared with the swapped ones of
  left-to-right in Chromium, it mirrors 23,136 styles whole (89%), 1.7.1 11,147 (43%), and the logical names all of
  them. It follows `dir` and not `direction`, a default Vite 8 build turns it into a list of languages, and it needs
  code that decides where each mirrored rule stands, which the logical names do not.
- **Every slot of a recipe with parts is a part.** A component would publish its internal elements, or split one
  recipe in two and repeat its variants.

## Evidence

Every case below is or becomes a test in the repository: type tests, a type-performance check on generated kit-scale
compositions, a declaration test, cross-package tests that build an application against a packed library, build tests of
hashed names and of `$rtl`, and browser tests of `$rtl` and of selector states. The results come from runs made while
this record was written, with TypeScript 6.0, 7.0 and the native preview of 7 and WyW 2.7.2, and those tests repeat
them. Of the browser tests that the table names, `test/browser/fit/rtl-probe.test.ts` and
`test/browser/fit/selector-state.test.ts` run on hand-written CSS, some of it after a minifier,
`test/browser/fit/rtl-builds.test.ts` on saved CSS of builds with dx-styles 1.7.1, and
`test/browser/cascade-rtl.test.ts` and `test/browser/rtl-mirror.test.ts` on CSS that the tests build with this version
of dx-styles. They ran in Chromium 160, Firefox 162 and WebKit 27.2, and each browser result names the engines that ran
it. The Test column names the test that shows a row, or says that the implementing pull request adds it. What a row
gives as "expected" or "not run" comes from no run.

| Case | Result | Test |
| --- | --- | --- |
| Types at the scale of large kits: 90 and 180 blocks of ten parts over one vocabulary of 50 states on attributes, four states on a part, checked in the library and in an application against its declarations | the smaller library takes 22,000 to 32,000 instantiations with TypeScript 5.8, 6.0, 7.0 and 7.1, and the double size at most 1.7 times that; the test sets a ceiling per compiler | `test/type-performance/contract-cases.test.ts` |
| The same package with each block extended once: two parts of the block listed, one added, two states defined | the smaller library takes 57,000 to 72,000 instantiations, and the double size at most 1.9 times that; the test sets a ceiling per compiler | `test/type-performance/contract-cases.test.ts` |
| One large block with many extensions, and one composition of many extensions | inferred without annotations; the cost grows linearly in each dimension, with no instantiation-depth error | to come with `composeParts()` |
| Part declarations shaped like those of public component kits (compound components, slot-based components, optional modules that ship their own styles, a kit built on another kit's select), written against the types that this record describes | they type-check, and the only errors are the ones the rules intend; the type tests that the implementing pull requests add carry these shapes | to come: the implementing pull request adds it |
| Every rule for a call of `defineParts()`: names, classes, the forms of an entry, values, selectors, listed and local states, two states of a part on one attribute, unknown keys | one message in a build of the semantic and of the atomic output, in the package root and in `dx-styles/test-support` | `test/parts.test.ts` |
| Every rule for a call of `extendParts()`: the block, a part and a state of the block and of the extension, their classes and attributes, and a block with a version, a kind, a field or a form that this version does not know, used by the call and not used | the same: one message in both outputs and both entries; what the call does not use passes, and so do a selector and a value of the block that `defineParts()` refuses | `test/extend-parts.test.ts` |
| Accepted and refused selector states | each accepted one gives the recorded `is`, `not` and `when` in a build and without the plugin, and stylis 4.3.0 and 4.4.0 leave all three as they are; each refused one gives one message in every entry; Chromium, Firefox and WebKit know the selectors of each accepted one, all listed pseudo-classes among them | `test/parts.test.ts` and `test/browser/selector-states.test.ts`, on `test/selector-states.json` |
| What TypeScript reports in a call of `defineParts()` or `extendParts()` and in a handle | a state that a part does not list and does not have as a local one, a base that is no block, a value that a state does not have, an entry of a wrong type, an unknown option in a literal, and an unknown key that stands alone; an empty entry, an empty list, and `value` beside `values` compile; TypeScript 5.8, 6.0, 7.0 and 7.1 agree on every line | `test/contract-types.test.ts` |
| A block whose vocabulary is imported from a package without dx-styles, or spread, and one with a field that is `undefined` | the call becomes one object literal with no `undefined` in it, equal to what the functions without the plugin return | `test/parts.test.ts` |
| An application style reading the parts of a packed library, also through a second package that re-exports them by name, under `eval.strategy` `static` and `hybrid` | the same CSS in both, without running the library | `test/consumer-harness.test.ts` |
| The styles of a library that reads its own extension, with the block, the extension and the style in one module and in three files, under `eval.strategy` `static` and `hybrid` | the same CSS in each | `test/extend-parts.test.ts` |
| An application style reading the extension that a second kit, built against the packed library, publishes, alone and spread with the block | the same; the kit's published module has no import left | `test/consumer-harness.test.ts` |
| The same re-exported with `export *`, or published contracts wrapped in `Object.freeze` or declared with `var` before an `export { … }` list, as bundlers write them, under `eval.strategy: "static"`; parts under a `Symbol.for` key, in a run by hand | not statically analyzable | `test/consumer-harness.test.ts`, but for the symbol key |
| A library that exports an inferred, an annotated and a spread block, the same of an extension, and contracts with a part of each in `declaredOn`, built with declaration emit; an application that type-checks against the declarations | the declarations name `Block`, `BlockMeta`, `Extension`, `ExtensionMeta` and `Part`; the application reads states, values, names and declared classes with their types, and the negative cases fail | `test/published-declarations.test.ts` |
| An application with another version of dx-styles than the library | it reads the library's block and extension, extends the block with a class of its own, and the negative cases still fail | `test/contract-types.test.ts` |
| Every rule for the `part` of `recipe()` and the `parts` and `slots` of `slotRecipe()`: a value of another kind, an extension, a changed or incomplete block, a slot with the name of a part, a default or a compound variant without its value, and a handle or a block with a version, a kind or a field that this version does not know | one message in both outputs and both entries | `test/recipe-parts.test.ts` |
| The classes of a recipe with parts, in the semantic and the atomic output, with `minifyClassNames` and under a cascade layer, compared with the same recipe without parts | the readable class stands first and whole, on parts without styles too; the other classes and the CSS are equal | `test/recipe-parts.test.ts` |
| A recipe over the parts of a published package and of another module, under `eval.strategy` `static` and `hybrid` | the same definition; the built module does not import the parts | `test/recipe-parts.test.ts` |
| The definitions that this version builds, in the runtime of 1.7.1 | it returns the readable classes and makes style handles of them | `test/cross-major.test.ts` |
| A library that exports recipes with parts, with and without variants, built with declaration emit; an application that type-checks against the declarations | the declarations name only types that the root entry exports; the negative cases fail | `test/published-declarations.test.ts` |
| What TypeScript reports in a recipe with parts | a misspelled part, slot, axis value or key, an extension or one part as `parts`, a block or a class as `part`; recipes without parts and wrappers over `SlotRecipeConfig` compile as before; TypeScript 5.8, 6.0, 7.0 and 7.1 agree on every line | `test/contract-types.test.ts` |
| An application with another version of dx-styles than the library | it reads the library's recipes and makes a recipe over the library's block, and the negative cases still fail | `test/contract-types.test.ts` |
| What TypeScript reports in the handles of a recipe, and in the props that `splitRecipeProps()` takes apart | a misspelled axis, value or slot, also of a recipe written in the call and of one over parts, and any axis of a recipe without variants; an annotation with a name that the recipe does not have; other props keep their literal types; a value under a numeric key is its text; `{}`, a map of classes, a style, a class and a part are no `StyleHandle`. One mistake compiles: the handles of a recipe without variants, annotated as those of another recipe; a value read there stops the build. TypeScript 5.8, 6.0, 7.0 and 7.1 agree on every line | `test/contract-types.test.ts` |
| The same with the recipes and the handles of a library that has another 2.x, and with the recipes of 1.7.1 | the same errors and types; `css()` takes the handles of 1.7.1, an annotation with `StyleHandle` or `RecipeStyleHandles` does not | `test/contract-types.test.ts` |
| What an editor offers after the dot of a handle, and in the variants of a slot recipe with and without parts | the axes, the values and the slots; in a slot, the CSS properties | `test/completions.test.ts` |
| A library that exports recipes without variants and handles, annotated and inferred, built with declaration emit | the declarations name only types of the root entry, and the handles print no style | `test/published-declarations.test.ts` |
| A library that names each exported type with its parameters, once without those that have a default, and variants of a form that this version does not write | it compiles, and each type that an entry of the package exports is in it; a lost name or parameter, a default that is lost or changed, a constraint to this version's variants and another key of `StyleHandle` fail | `test/contract-types.test.ts` |
| Every rule for `variantAttributes` in the config, for the axes and for their values, in the build, without the plugin and in `dx-styles/test-support` | one text in all three | `test/variant-attributes.test.ts` |
| What `variantAttributes()` gives for a recipe that the build compiled and for one without the plugin: defaults, boolean and valued axes, a value that the axis does not have, `null`, lists and `"constructor"` | equal attributes; nothing for a value that is not there | `test/variant-attributes.test.ts` |
| A definition with `variantAttributes` in the runtime of 1.7.1 | the classes are those of a recipe without the field | `test/cross-major.test.ts` |
| A kit that writes the attributes on a trigger and on a popup in a portal, and an application that selects them in plain CSS with the selectors of the kit's manifest | each rule applies where the kit's variant does, in the semantic and the atomic output, with and without `minifyClassNames`; run in Chromium | `test/browser/variant-attributes.test.ts` |
| The type of the attributes of a recipe, of one of another copy and of one of 1.7.1 | the names of the attributes for its axes; a misspelled axis or value is an error; TypeScript 5.8, 6.0, 7.0 and 7.1 | `test/contract-types.test.ts` |
| The same with the parts types private, or with brands under `unique symbol` keys | declaration emit fails with TS4023; with symbol keys, the application rejects the library's block | to come: the implementing pull request adds it |
| A kit's extension of a base kit's block, built against the base and then against a base minor that adds a part or a state | an added part with the kit's key stops the build if the kit gives its part a class; without one the kit's entry becomes a placement on the base's part. A state with the kit's name and other selectors stops it, and so does one that the base puts on a part and that reads an attribute of a state that the kit has there. An equal state passes and leaves the kit's `states`. Prefixed keys and names, with a selector state on the attribute, give the same declaration and new part against both | `test/extend-parts.test.ts` |
| The default salt on this version's output, against 1.7.1's: two kits with the same file layout and different package names, with every call kind that makes a hashed name (themes, `createVar()`, `css()`, `keyframes()`, an inline `@keyframes`, recipes and slot recipes), in the semantic output with `displayName`, and without it under `minifyClassNames`, and in the atomic output with `displayName`, from the WyW CLI and from a Vite library build | each hash that WyW gave in 1.7.1's output is replaced by the salted one, and the rest of the files stays the same, apart from names computed from the style itself; an atom gets a new name only when its rule holds a hashed name; contract leaf names stay 1.7.1's; the CLI with `-r src` and the Vite build give one kit the same names; the two kits share no hashed name, and share some when `classNameSlug` keeps WyW's own hash (read in the semantic output with `displayName`) | `test/default-salt.test.ts` |
| The element form (`.x:dir(rtl)`) of an authored key against 1.7's form of `$rtl` (`:dir(rtl) .x`) in hand-written CSS: light-DOM cases with left-to-right islands, a `dir=auto` ancestor and `dir=auto` on the element, and the top element of a shadow tree and an element below it | 1.7's form disagrees with the element's own directionality in 6 of 13 light-DOM cases and misses the top element of a shadow tree whose host is right-to-left; the element form fails none of them, at the same specificity, (0,2,0); checked in Chromium, Firefox and WebKit | `test/browser/fit/rtl-probe.test.ts` |
| An element with its own `dir="rtl"` or `dir="ltr"`, a root element with its own `dir="rtl"`, and a direction set by the `direction` property, in hand-written CSS in both forms | in hand-written CSS, with its own `dir`, the element form follows the element's direction and 1.7's form does not; under the `direction` property neither form follows it, and a logical property does; checked in Chromium, Firefox and WebKit | `test/browser/fit/rtl-probe.test.ts` |
| The element form on built CSS that keeps `:dir()`: Vite, Next.js Turbopack, Rsbuild and Parcel builds with a setting that keeps it, Next.js's webpack build, Parcel without a browserslist, Tailwind CSS v4's own pass, and WyW's own CSS in a Next.js Turbopack build at its default targets | the element form, on `::before` too, follows the element's direction on every page read, in left-to-right islands, under and on `dir="auto"`, and at the top of a shadow tree; that holds only where the build keeps `:dir()`; checked in Chromium, Firefox and WebKit, except one page: for WyW's own CSS in a Next.js Turbopack build that rewrites the application's other stylesheets, a shadow tree in a page with `lang="ar"` was read in Chromium and WebKit only | `test/browser/fit/rtl-builds.test.ts`, on saved CSS of these builds; `test/pipeline/rtl-vite.test.ts` and `test/pipeline/next-example.test.ts` build with Vite and with Next.js Turbopack and show that `:dir()` is kept |
| `$rtl` on a Vite 8 production build at its default CSS target, which rewrites `:dir(rtl)` into `:is(:lang(…))` | 1.7.1's output does not mirror a page with `<html dir="rtl">` and no right-to-left `lang`, nor content below a `dir="auto"` ancestor with right-to-left text, nor an element of a shadow tree whose host is right-to-left by `dir` alone, and it mirrors left-to-right content inside `lang="ar"`; a page with `<html lang="ar" dir="rtl">` still mirrors, except at the top of a shadow tree; the element form follows the element's language, not its direction; checked in Chromium, Firefox and WebKit, except a shadow tree in a page with `lang="ar"`, which was read in Chromium and WebKit only | `test/pipeline/rtl-vite.test.ts` for the rewrite; `test/browser/fit/rtl-builds.test.ts` for the browser reads, on saved CSS of Vite 8 builds |
| The same style on CSS that other builds rewrite: a kit's CSS in Next.js's default Turbopack build, Rsbuild at its defaults, Parcel with the browserslist `defaults`, and Vite with Tailwind CSS's plugin | on each of the 11 pages read, both forms give what they give on the Vite 8 build above, so the element form follows the language there too; checked in Chromium, Firefox and WebKit, except the top of a shadow tree in a page with `lang="ar"`, which was read in Chromium and WebKit only | `test/browser/fit/rtl-builds.test.ts`, on saved CSS of these builds |
| `$rtl` on this version's output, from a default Vite 8 library build | the sides follow the direction of the element, not its language: on an element with its own `dir`, on a page with `<html lang="en" dir="rtl">`, below an element with `direction: rtl`, on `dir="auto"` by its text, on `::before`, on both items of a list of pseudo-elements, on a selector in a `":global()"` block, and at the top of a shadow tree under a host with `dir="rtl"`; not in a left-to-right island, nor on `dir="ltr"` with `lang="ar"`; checked in Chromium; the other engines run it in CI | `test/browser/cascade-rtl.test.ts` |
| Whole styles with `$rtl`, written ones and random ones with states, at-rules, children, pseudo-elements and shorthands, states of parts, recipes with and without parts, and joined classes: without `cascade`, with it, and as atoms, at two widths | in right-to-left every element, its `::before` and its child have the values of left-to-right with the sides swapped, on a right-to-left page, on an island and by the `direction` property; a left-to-right island of a right-to-left page has the values of left-to-right; checked in Chromium; the other engines run it in CI | `test/browser/rtl-mirror.test.ts` |
| `$rtl` on a class with one without it on the element, in both orders, and in vertical writing set by an ancestor | right-to-left has both sides; the left padding is the top one; checked in Chromium; the other engines run it in CI | `test/browser/cascade-rtl.test.ts` |
| The names of the sides in builds: Vite 8 at its default target, at a raised one, at Chrome 64 and Safari 12, with a `build.target` of `es2019` alone and beside a raised `build.cssTarget`, with esbuild as the minifier and in the dev server; Next.js 16.5.1 with Turbopack and with webpack, a kit's CSS and the application's own | the logical names are kept in all of them but the one at Chrome 64 and Safari 12 and the one with `es2019` alone, where each side asks for the language; the webpack build joins `padding` and `padding-top` and keeps the side of `$rtl` behind them | `test/pipeline/rtl-vite.test.ts`, `test/pipeline/next-example.test.ts` |
| The keys `&:dir(rtl)`, `:dir(rtl) &` and `&:dir(rtl)::before` beside a side of `$rtl`, also in a `":global()"` block and below a key for an ancestor, on a Vite 8 library build that keeps `:dir()` | they do nothing in left-to-right and give the sides that the author wrote in right-to-left; checked in Chromium; the other engines run it in CI | `test/browser/cascade-rtl.test.ts` |
| A mirrored `::before`, written `.x:dir(rtl)::before` and `:dir(rtl) .x::before` in hand-written CSS, on a right-to-left page, on a left-to-right island and on an element with its own `dir=rtl` | both forms are valid, and on the right-to-left page both mirror; on the island and on the element with its own `dir`, the element form follows the element's direction and 1.7's form does not; checked in Chromium, Firefox and WebKit | `test/browser/fit/rtl-probe.test.ts` |
| The order `.x::before:dir(rtl)`, a pseudo-class after the pseudo-element | the rule is dropped, and `::before` keeps its unmirrored margins (`5px / 0px`); checked in Chromium, Firefox and WebKit | `test/browser/fit/rtl-probe.test.ts` |
| The routes for kits that key right-to-left in another way, in hand-written CSS: the selector state `:is(.acme-rtl, .acme-rtl *, [dir=rtl], [dir=rtl] *)`, the `:where()` forms, a direction-sign custom property under `[dir=ltr]` and `[dir=rtl]`, and logical properties | the selector state matches under the class and under the attribute, also in a left-to-right island of a `dir="rtl"` page, and not under `dir="auto"` with right-to-left text, at (0,2,0); `.x:where(:dir(rtl))` and `:where(.northwind-rtl) .x` weigh (0,1,0); the sign follows the nearest `dir="ltr"` or `dir="rtl"` only when both selectors set it, and does not follow `dir="auto"`, where `:dir(rtl)` on the element does; `padding-inline-start` follows the element's direction however it is set; checked in Chromium, Firefox and WebKit | `test/browser/fit/rtl-probe.test.ts` |
| The selector state `:is(:not([data-density]), [data-density="comfortable"])`, for an attribute whose absence means one value, in CSS written for the test | on a part it matches the absent attribute and the value `comfortable`, not `compact`; on a root without the attribute it reaches every part inside; it weighs as much as one attribute selector, so against an attribute rule on the same part the later rule wins; checked in Chromium, Firefox and WebKit | `test/browser/fit/selector-state.test.ts` |

Prior art. Extensions serve feature modules that ship their own styles (AG Grid 37's modules), an editor's optional
extensions that bring their own nodes and styles (Tiptap's mention and table extensions, ProseMirror's
`prosemirror-tables` with its column resize handle), layers that add parts in a lower package's namespace (Ark 5.40.1
over Zag), and kits built on a base kit's components; a kit may also declare one block for a whole component (MUI X
documents its data grid's parts and states in one class list), or add parts under its own names as blocks of its own
(Chakra, Park UI, shadcn/ui). A styled kit keys its parts by the anatomy that a headless library publishes (Park UI's
slot recipes take their slots from Ark's anatomies). Libraries that write variant attributes: Mantine (documented),
shadcn/ui and shadcn-svelte, Primer, Astryx, Taiga UI and Backstage UI (`data-variant`, `data-size` and boolean
props). Primitives that write state attributes: by presence, Radix, Base UI, Headless UI, Zag and Ark, and Fluent's
headless proposal; with `"true"`, React Aria and HeroUI; with `"true"` or `"false"`, Primer and PrimeVue.
Web-component kits reflect attributes on their hosts. A popover portaled from its trigger, and a field whose menu is
teleported, carry variant attributes on two parts (Ariakit; Vue field components). Kits for Angular, and kits that
share one design language across frameworks, keep their styles in framework-free packages (PrimeNG's styles, shared by
its three frameworks; Kendo UI's themes; Taiga UI; Skeleton's common package, shared by its Svelte and React
packages); kits publish components for the application's compiler under Solid's `solid` condition (Kobalte, Ark) or
with svelte-package; copied component source runs in Analog projects (Spartan UI). After `::part()` only
pseudo-classes and pseudo-elements may follow, never a class or attribute selector (CSS Pseudo-Elements 4, §5).

## Consequences

- New tags: `defineParts` and `extendParts`, which emit no CSS; the changelog lists them, and lists which exports emit
  CSS.
- Readable classes are global: two copies of a library on one page share them, and rules written with `when` apply to
  both. Two copies of a kit built from the same file paths share their hashed classes as well as their readable ones.
- Hashed names are salted per package by default. Without a salt, two kits get equal hashed names with different rules
  when a style module sits at the same path below each kit's WyW root, with the same call index and binding name (with
  `displayName` off, WyW's default, binding names with the same first letter). That holds for every hashed name: the
  classes of `css()`, recipes, slot recipes and themes, the hashed classes of recipes with parts included, `createVar()`
  properties, and `keyframes()` and inline `@keyframes` names, in the semantic and the atomic output, from the WyW CLI
  and from a Vite library build. On a page with both kits the later layer then styles both kits' elements; with no
  layer, and within one shared layer, the later stylesheet does; keyframes, which stay outside the layer, follow the
  later stylesheet. So when WyW's `classNameSlug` is unset, dx-styles mixes the `name` in the nearest `package.json`
  above the style module that has one, and the module's path relative to that package, into the hash of each of these
  names. The names keep their form; a hash can be one character longer or shorter. They no longer depend on which folder
  a build takes as its WyW root: the CLI with `-r src` and a Vite library build of one kit give the same names, given
  the same input files. A module with no `package.json` that has a name, in its folder or above, keeps WyW's name; the
  walk is the one that the build's read of the kits that `cascade.after` names follows (the record on cascade layers).
  The walk takes the nearest `package.json` with a `name`, passes one without a name that declares no dependencies and
  no workspaces, and stops with no package at one without a name that declares some, at a `node_modules` folder, at the
  file system root, and for a file name that is not a path. So an application, an example or a workspace member whose
  `package.json` has no `name` keeps WyW's names when that file declares dependencies or workspaces; a workspace member
  without a name that declares neither takes the name of the package above it, such as the root of a monorepo, if there
  is one. When WyW's file name carries a query, as a framework's virtual module of a file does, the query stays in the
  hash input after the path. A set `classNameSlug` decides alone. Contract leaf names are never salted: WyW's slug does
  not make them, their hash input is fixed for 2.x (the record on custom property contracts), and the run-time path
  computes them without a `package.json`. Atoms stay unsalted: an atom's name stands for its declaration and is shared
  by design; an atom whose declaration names a hashed name, a keyframes name in `animation` or a `createVar()` property,
  or whose selector holds a hashed class, as a `& + &` rule's does, changes with that name. The default does not
  separate two versions of one package: a kit whose versions may share a page sets `classNameSlug` with its package name
  and major version, for example `` (hash, title) => `northwind2-${title}_${hash}` ``. Readable names stay the kit's to
  keep apart: its token prefixes, readable part classes, named themes and layer name, versioned the same way.
- Styles with `$rtl` are checked by hand when a library moves to 2.0: left-to-right keeps its values, but right-to-left
  now has what left-to-right has, also where 1.7's second rule won over a shorthand, a state or an at-rule key. These
  have no message: a class without `$rtl` next to one with it (set `$rtl: true` in both), a reset for a tag (write the
  shorthand), a vertical writing mode or a `direction` from another class or an ancestor (add `$noflip: true` and an
  `&:dir(rtl)` key), an element with a `dir` of its own, such as `<input type="tel">`, or `dir="auto"` with
  right-to-left text on a left-to-right page (write both sides under `$noflip: true`, one in a `[dir="rtl"] &` key), and
  build targets below the browsers named above (raise them). Snapshot tests of `$rtl` styles change, and test DOMs
  without the logical names give an empty `paddingLeft`. A key such as `[dir="rtl"] &` is written like any other:
  `right: 4` in it is 4 pixels from the left on a page with `<html dir="rtl">`, where 1.7 did not mirror it. Add
  `$noflip: true` to the key: `&:dir(rtl)` does the same only in a build that keeps `:dir()`. A package built with 1.x
  keeps its `:dir(rtl)` rules, which win in right-to-left over a later class of an application on 2.0 until the package
  is built again or put into a lower layer. In the atomic output the atoms of authored `:dir(rtl)` keys keep their 1.x
  names and keys. The changelog lists the other cases.
- Readable classes, states and their attributes become part of a library's semver contract; the manifest shows a
  rename.
- Adding a state name with another definition to a published block is an error in every extension that already declares
  it, and adding a part key is one in every extension that gives its part of that key a `className`; the error names
  both declarations. A kit that extends another package's block finds such a clash at its next build, so it names the
  part keys and the state names it adds apart from the base's, with a prefix of its own (`northwindBadge`,
  `northwindLoading`), as well as its parts' classes and its attributes. Without a prefix, the downstream's entry for a
  part key that a base adds in a minor becomes a placement on the base's part, where `className` is an error. The
  downstream can then fix it only by renaming a published handle (`badge` becomes `northwindBadge`), a break for its own
  users. If its part has no `className`, there is no error: both elements then have one class. An application that
  spreads the base and the downstream's published extension gets the downstream's part under that key, also without an
  error. A build stops too when a base's minor puts a state on a part whose attribute and value an extension's state on
  that part already uses: an error at the downstream's next build. ARIA and HTML attributes have standard names that
  cannot be named apart, so for an attribute of a base part a downstream uses the base's own state when it has one, and
  otherwise writes a selector state under a prefixed name (`northwindLoading: { selector: '[aria-busy="true"]' }`),
  which gives the same handle strings and does not meet the attribute rule. A base's changelog names the part keys and
  state names it adds to blocks that others extend.
- An extension's literal holds the parts it lists, so a module's export styles that module's parts; the block's other
  parts come from the block's export. Its handles of the block's parts are copies from the version of the block that it
  was built with. An application that updates only the base finds a new state or value in the block's handles and not in
  the extension's, also in a spread of both. TypeScript reports the missing key where the extension has an inferred
  type, and nothing reports that `any` lacks a new value. The guide says to take each owner's states from its own
  export.
- The shape of published parts values and the exported parts types become part of dx-styles' 2.x contract: fields and
  types are only added within 2.x. A library that publishes a field or form added in a later 2.x needs that version in
  applications that extend its parts or style them with recipes.
- Later forms that change what readers build force such an upgrade, and are accepted as such: new state forms (a
  default on a valued attribute, sets of classes, open values; 2.0's route is a selector state), extensions of
  extensions, new handle fields, host-rooted blocks and part names, pseudo-element parts, a relaxed conflict rule, a
  run-time export that a kit's published JavaScript calls, and a type parameter that kits' declarations print.
- Recipe handles are typed by their slots or parts, private slots and variants, for every recipe in 2.0: a misspelled
  key is a type error.

## Verification

Class order with and without `minifyClassNames` and in atomic output; parts without styles; private slots; declared and
derived classes and their checks; the conflict rules within a call and across two files, with messages that name both
declarations; extension states seen only by the extension; every entry form through `is`, `not` and `when`, with golden
selectors, `.any` and `not.any` over the declared values included; the presence, value, selector, class and key errors;
a block keyed by an external union; a block without a root; a nested block; the combining forms and pseudo-element keys
built by an application under `eval.strategy` `static` and `hybrid`; `$rtl`: the names of the sides, authored
right-to-left keys, `":global()"` blocks, the build errors for vertical writing, `direction` and `::first-letter` and of
the atomic output, and, on 2.0's own output in Chromium, Firefox and WebKit, whole styles compared between the two
directions, elements that have their own `dir` and authored right-to-left keys; readable classes in `css()` and
`resolveStyle`; the same readable names and data without the plugin; `@ts-expect-error` tests and a type-performance
check of generated kit-scale packages; declaration emit of blocks, extensions and recipes, which names only the exported
aliases, with an application on another version of dx-styles type-checking against it, and a library type-checked
against one newer copy; readers of a value from a later 2.x; a base built later that adds a part key an extension
already uses, against the extension's unprefixed key (an error at the downstream's build) and its prefixed key (passes);
a 1.7 runtime reading a 2.0 definition; a published library read by an application build with `eval.strategy` `static`
and `hybrid`; `variantAttributes` on declaring recipes, default values, boolean and valued axes, carrying parts and
collisions.

## Follow-up

- Documentation: parts and states, combining states, pseudo-elements and global names, variant attributes, publishing
  a styling entry, kits built on another kit.
- A scoped form of `when` that stops at a nested block (`@scope` with a lower boundary): its browser support and how
  stylis handles it are evaluated while recipes with parts are implemented; it is not part of 2.0 and may be added
  after it.
- Readable classes for variant values on recipes with parts: not in 2.0; may come in a 2.x minor.
- `variantAttributes` for recipes without parts, and `true` or one key in the config of a slot recipe.
- A type error for a recipe that does not declare `variantAttributes`, as a mark on that recipe.
- A readable output target for markup that is rendered without the library's JavaScript, with both hook forms,
  classes and attributes; until then such markup carries the classes that a recipe call returns.
- Custom elements: blocks styled from inside their own shadow root, part names and host states. They rest on a WyW
  option that gives a module's CSS as text or at a stable path instead of importing it
  ([wyw-in-js/wyw-in-js issue 543](https://github.com/wyw-in-js/wyw-in-js/issues/543)).
- A kit published through WyW's CLI keeps every dx-styles call in a `.ts` style module that also emits CSS (see Context)
  until the CLI rewrites modules that emit no CSS and writes usable JavaScript
  ([wyw-in-js/wyw-in-js issue 544](https://github.com/wyw-in-js/wyw-in-js/issues/544)).
- A block-level template for part classes; a class shorthand for selector states.
