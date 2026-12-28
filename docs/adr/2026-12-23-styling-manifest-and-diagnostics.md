# Styling manifest and cascade diagnostics

Status: Accepted, implemented (2026-12-28). Proposed 2026-12-23.

Amended: 2026-12-23, with the diagnostics, which are now in the repository: the DOM of Angular's server rendering is
checked, the Evidence names the tests of the diagnostics, and an argument that no check can use is a `TypeError`.

Amended: 2026-12-24, with `defineParts()`: two states on one attribute are an error only on one part, as the record on
parts and states says.

Amended: 2026-12-24, with `collectStylingManifest()`: the record describes the manifest that is built. It is smaller
than the one designed first, and it has the values and the conditions of themes, which that one left out. The rest of
the design is under Follow-up.

Amended: 2026-12-24, with `variantAttributes` for recipes over parts: `recipes` has its entries.

Amended: 2026-12-25: the format of the file is experimental in 2.0, so a breaking change of it may come in a minor
release.

## Context

A library's public styling surface (parts, states, variant attributes, custom properties, themes, layers) should be
described in one machine-readable file, generated from its dx-styles declarations, so that reference documentation and
snapshot tests are built from it and a rename shows up as a diff. Nothing in dx-styles 1.7 produces it.

A reader also asks where the library uses each custom property: which part reads it, and so where an application sets
it, and which parts declare it. The recipe slot that holds a rule does not answer that: a nested rule in one part's
styles can declare a property on another part's element, such as a rule in a select's root styles that sets a property
on the trigger while the select is open. Only the rule's selector names the element that receives a declaration. A
library can answer without such facts, by the prefix of a component's contract and by `declaredOn`.

The file is a contract that libraries commit and compare, and that other tools read: documentation generators,
catalogs, editors. Its format has to be exact: which entry is which, in what order, and what a reader does with a field
it does not know. Tools that document web components already read the Custom Elements Manifest, and the file can share
its fields for custom properties.

Parts, readable classes, states and variant attributes select elements in the tree that holds the library's
stylesheet: the document, or a shadow root into which the library's built CSS is adopted. They do not cross a shadow
boundary. A custom element that renders its own shadow root publishes `part` names, states of its host (attributes,
classes or custom states, matched from inside as `:host(...)`) and properties scoped to one element, which 2.0 does not
model. A custom state of an element that carries a part class is an ordinary selector state (`:state(checked)`).
`$rtl` follows the direction of an element inside a shadow tree too, which it takes from the host. A host form comes
with host-rooted blocks. A library of such custom elements builds its global CSS (tokens, themes, layers) and any
light-DOM components on 2.0; host forms, part names, unprefixed properties scoped to one element, and a per-module
stylesheet for shadow roots are follow-ups.

Separately, a layered library depends on the application's layer order, which no build can see: the application writes
it, and a wrong order shows only in the browser.

This record uses terms that the others define: the `cascade` option, sublayers, trailing layers and the published
`"dx-styles".layers` field (the record on cascade layers); contracts, leaves and `declaredOn` (the record on custom
property contracts); theme calls (the record on themes); parts, part handles, private slots, states, extensions,
compositions, variant attributes and `$rtl` (the record on parts and states).

## Decision

### Manifest

- When the build writes WyW metadata (`outputMetadata`), each call that declares surface (`createTokenContract()`,
  `defineParts()`, `extendParts()`, `createTheme()`, `createGlobalTheme()`, and `recipe()` and `slotRecipe()` over parts)
  pushes a `dx-styles:manifest` artifact next to `dx-styles:explain`, and WyW writes both into the metadata file of the
  module. The WyW CLI and Vite integrations write these files.
- The artifact is `{ version: 1, kind, … }` with the literal that the call has made anyway: the value of a block or an
  extension, the leaves of a contract with its prefix and `internal`, the values and the `extra` of a theme with its
  target and, under `cascade`, its sublayer and the place of that in the order. An extension adds the declaration of its
  block, which may be another library's and then has no metadata in this build. That of a recipe is its entry in the
  file, with the attribute of each axis for the collector. A build without metadata makes no such artifact, and its CSS
  and JS are the same with and without.
- `collectStylingManifest(files)` from `dx-styles/manifest` takes the metadata files of one build, parsed, and returns
  the manifest. The library writes it as JSON, commits it, and may publish it with its package. A package that publishes
  it exports it at the fixed subpath `./styling-manifest.json`, so a tool finds it at `<package>/styling-manifest.json`.
- The inputs come from one build. A library that builds into one folder more than once, such as an ESM and a CommonJS
  build, or that has several output folders in one build, has more than one metadata file for each module. Two inputs
  with the same source file are an error that names the file. The collector does not compare their content: after a watch
  rebuild, some copies are stale, and a comparison would report conflicts that are not there. The metadata of a module
  that is gone looks like any other, so the library empties the output folder first.
- Inputs without a declaration, with an artifact of another `version`, or of another form, such as paths or texts, are
  an error too: an empty manifest would look like a library without a public surface.

The manifest holds what has a reader today: a reference page, an editor, and a test that selects a part in a state or
compares the colors of a theme. Everything else that this record designed before is under Follow-up, since a field can
be added in any release, and to take one back breaks its readers.

### Format

Beside `version: 1` there are four lists.

- `blocks`: `name` and `parts`. A part has its `key`, its `className` and its `states`; a state has its `name`, its
  `selector`, the `attribute`, and `value` or `values`, a list of `{ value, selector }`. A block that another library
  declares, and a part of it, carry `extension: true`. Such an entry has only the parts and states that this library
  adds. The states of the block that the part had already are not among them. Where the build has the block too, the
  extension's parts and states are in the entry of the block, without a mark.
- `variables`: `name`, `contract` (the prefix), `default`, `description`, `category`, `stability`, `deprecated` and
  `declaredOn`, whose items are `"themes"` or `{ block, part }`. Internal contracts are left out. `name`, `default`,
  `description` and `deprecated` follow the `cssProperties` items of the Custom Elements Manifest in name, type and
  meaning, so an export to that format maps them one to one.
- `themes`: `className` or `selector`, `sublayer`, `condition` and `variables`, an object of values. An entry is what a
  theme sets on one target under one list of at-rules, the outermost first. A target that is one class is a `className`,
  whichever theme call writes it, so it has one spelling in the files of all libraries. The entry without a `condition`
  is always there, also with no variables, since a theme may set regular properties alone. Calls on one target and
  sublayer share their entries. A theme's properties of an internal contract are there: a value of a public one may refer
  to them.
- `recipes`: `block`, `parts` and `variants` of each recipe over parts. A part has its `key` and its `className`, since
  the block may be another library's, and `variantAttributes: true` where it carries the variants as attributes. A
  variant has its `axis`, its `default` and its `values`, a list of `{ value, selector }`. A recipe without parts is left
  out: an application has no class for its elements. A recipe that does not declare variant attributes is there without
  selectors, since a reference page lists the variants of a component. A `default` that is none of the values, such as
  `false` beside `true` alone, is left out.

`category` is the heading under which reference docs list the property; dx-styles gives it no meaning, and it is
independent of the contract's groups. `stability` has two values, `experimental` and `stable`, and `deprecated` is
separate. Lifecycle words map onto them: alpha, beta, preview, labs, draft and prototype are experimental; ready, active
and public are stable; a name that is not documented is internal, which is not a stability value.

`declaredOn` lists where the library's dx-styles rules may declare the property. An empty list allows none. No list
means that the library does not say. The list says nothing about values set at run time or about who else sets the
property, and an empty list does not mean "set by applications". Nothing checks the library's rules against it yet.

- **Text.** One library gives one text, whatever tool built it, on whatever machine, and in whatever order the files
  come. Blocks are sorted by name, contracts by prefix and first property, themes by the sublayers of the build and then
  by target, recipes by block, and ties by the JSON text of the declaration, all in code-point order: the locale's
  collation would sort differently on another machine, and a committed file would change with it. Inside a declaration
  the declared order stays. The file has no field for a module or a binding. A generated name holds the name of its
  constant and a hash of the path of its module and of its place there, and changes with each of them: the class of a
  theme without a `name`, and the names of `keyframes()` and `createVar()` in values.
- **Selectors are copied.** The selector of a variant is made of the attribute that the recipe's definition writes, and
  a boolean axis without a default has none for `false`, as the record on parts and states says. A state's `selector` is
  what its handle appends after `&`: for a state with a list of values, the condition that matches any of them. Readers
  copy these strings and never build a selector from an attribute and its values, so a later form of state whose strings
  differ reads right in every reader. The values are a list, since JavaScript puts integer-like keys of an object first.
- **Left out is not recorded.** An absent field says that the file does not record something, so a later release can
  start to. Some absences have a meaning, which is as fixed as that of a field: a property without `stability` is stable,
  an entry of a theme without `condition` always holds, a state without `attribute` is one on a selector, a state with
  an `attribute` alone is its presence, a variant without `default` has none of its values where none is chosen, and a
  block or a part without `extension` is the library's own.
- **Open format.** The manifest is informational: no dx-styles API reads it. Readers ignore fields they do not know and
  keep values of enumerated fields that they do not know as strings, and the type `StylingManifest` is open in the same
  way. Within one `version`, fields are only added, and enumerated fields may gain values.
- **Experimental format.** A breaking change of the format raises `version`, and may come in a minor release whose
  changelog says what to change in a reader. No reader outside this repository has used the file yet, and a format that
  is stable from 2.0.0 on could not change before 3.0. The mark covers the file and the type `StylingManifest`, and not
  the call of `collectStylingManifest()`. It goes in a minor release, once a reader outside this repository has shown
  that the format serves it.

A library built on another publishes its own manifest. A tool that joins the two resolves each by its package name,
`<package>/styling-manifest.json`: the downstream, the bases that it lists in its `peerDependencies` (or
`dependencies`), and in turn theirs. The published `"dx-styles".layers` chain holds layer names, not package names, so a
tool finds no manifest through it. The order between the libraries comes from that chain or from the application's own
layer statement.

### Checks across files

A build checks one call, or the calls of one file. The collector sees all of them, and stops where a name stands for two
things, since the file could state only one. One error lists every such name with both calls and their modules:

- a block declared twice, or two named themes with one name;
- a property that two contracts declare in different ways, or that a public and an internal one share. Equal
  declarations of two public contracts are one entry;
- over the calls that add to one block: a part with two classes; a class, compared ASCII case-insensitively, on two
  parts; a state of a part in two ways; two states of a part that one value of an attribute may match. Repeats that give
  the same selectors are one state, whatever their form. A state name may differ between two parts, as the local states
  of one call may;
- an axis of a recipe that writes the attribute of a state on a part that carries the attributes, where an extension in
  another module puts the state there. The build of the recipe reports the states that it knows;
- a custom property that two theme calls set on one target and sublayer, under any conditions and also with one value:
  no order between calls is promised, an at-rule adds no specificity, and conditions overlap, so the later rule would
  win without a word. `createTheme()` with the name `acme-dark` and `createGlobalTheme(".acme-dark")` have one target.
  The values of a media condition go into the `extra` of the call that sets the others, or into a later sublayer. A kit
  whose themes are alternatives on one selector, of which an application loads one, gives each a selector of its own, or
  collects each set of files alone.

These are not reported. An error for them would break builds that work today, so they can only come as a report that a
library asks for: two blocks with one class, two recipes over one part, a part that two extensions add alike, a class in
a state's selector or the name of a theme that is the class of a part, and a regular property that two themes set.

### Diagnostics

`checkCascade({ layer, anchors, root, output })` from `dx-styles/diagnostics` is meant for development builds:

```ts
checkCascade({
  layer: "acme",
  anchors: { after: ["reset"], before: ["app"] },
  root: document, // or a shadow root, whose layers are scoped to it
});
```

The library passes its layer and the application layers it expects around it. The anchors are arguments of the call,
not a build option, since the library's CSS never names the application's layers: `anchors` or `placement` in the
`cascade` option is a build error whose message points to this function and to the documented statement. The function
reads the stylesheets of `root`, its adopted stylesheets and imported ones, and never writes to them. It replays the
layer order of CSS Cascade 5 from the first declaration of each name, in statements and blocks alike (layers inside a
`@media` or `@supports` block count when the condition holds, layers inside `@container` always). It never looks for
the application's statement as one rule, because minifiers split a long statement into several. On a Tailwind CSS v4
page the first layer declaration may also be Tailwind's own `@layer properties;`, which Tailwind writes above the
application's statement when a utility in use needs one of its registered properties. The replay handles it; a check
of the statement's text, or of the first rule, would not. It reports:

- the library layer outside its anchors, with the statement to put first in the application's CSS;
- no rule in the library layer or its sublayers;
- unlayered rules that apply to every `button`, `input`, `select`, `textarea` or `a` and set margin, padding, border,
  font, background or color, with the two fixes: an application imports them into a layer declared before the library's,
  and a library moves its own global file into a declared sublayer before `themes`, in a file that opens with the
  statement the library's build writes (see the record on cascade layers). The browser tells which rules these are: the
  check makes the five elements in a document apart from the page, each with a class, and asks `matches()`. A list of
  selectors to compare with would miss `:where(button, input)` and `*:where(:not(img))`, which published resets use.

A dotted layer is placed by its first segment: for `vendor.acme` it checks where the outer layer `vendor` sits, and an
anchor equal to that segment is ignored. So two libraries that depend on each other keep their order inside one outer
layer only when the application orders them there, or when the later one names its base in `cascade.after`, whose
entries may be dotted (`after: ["vendor.acme"]`). A library built on another (`northwind` on `acme`) checks its own
layer with two lists of anchors. Its `after` anchors are the application layers that its base documents, then every
layer of its published `"dx-styles".layers` chain but its own. Its `before` anchors are its base's `before` anchors,
then each trailing layer of its bases. An anchor that no stylesheet declares is ignored, so one call serves
applications with and without Tailwind. A library that also ships a hand-written layer of its own checks that layer
with a second call. The check does not verify a library's own sublayer order.

By default (`output: "console"`) it prints each problem once as a warning; `output: "return"` only returns the report.
It lists stylesheets it cannot read (cross-origin) and skips them, and it does not throw on what it reads. The
documentation shows the call behind `process.env.NODE_ENV === "development"`, since test runners set `NODE_ENV` to
`test` and a test page that loads no library CSS would report a missing layer. The call belongs after hydration, on a
page that renders the library: some hosts load a library's CSS only with its components.

Its options and the `anchors` object inside them are closed. An unknown key, an unknown key of `anchors`, or an
`output` other than `"console"` or `"return"` throws a `TypeError` that names the key and the known keys. The options
are checked before the environment, so the call throws without a DOM too. A misspelled `anchors` then stops the call
instead of turning the order check off without a word. For the same reason a `layer` that is not a name, or an anchor
list that is not a list of names, throws one too. A `cascade` configuration spread into the call throws when it
holds a build key, such as `sublayers` or `after`; the call passes `layer: cascade.layer`. A throw is fine here, since
a library calls the check only in development.

Before it reads anything, it checks the environment. The report is supported only when the window of `root` has the
CSSOM classes of cascade layers (`CSSLayerBlockRule` and `CSSLayerStatementRule`), a `matchMedia` function and a
`CSS.supports` function, and `root` has `styleSheets`; a missing `adoptedStyleSheets` counts as no adopted sheets.
`matchMedia` and `CSS.supports` come from the root's window, never from globals. Otherwise the report is
`{ supported: false, order: [], problems: [], unreadable: [] }`: with valid options, nothing is printed and nothing is
thrown. That is the case without a DOM, in happy-dom up to 21.0.4, in jsdom before 30 (which has no `CSS.supports`), in
any later jsdom up to 31.0.1 without a `matchMedia` stub, and for a shadow root in jsdom before 31 (which has no
`styleSheets` there). Domino, the DOM of Angular's server rendering, is such a case too (checked with
`@angular/platform-server` 22.3.4). Some of these DOMs drop every `@layer` block with the rules inside it, and a check
that walked them would report a missing layer on a correct page and miss a real unlayered reset. The detection writes
nothing: it does not parse a probe sheet, and it does not ask `CSS.supports()` whether layers are supported, since some
of these DOMs answer `true` to any query.

The report has room to grow. Callers build the options of `checkCascade()`, which are closed and gain only optional
members within 2.x: a key that a minor adds was a `TypeError` before, so it changes no call that an earlier release
accepted. Only dx-styles builds the report and its problems. Within 2.x, `CascadeReport`, each problem object and
`StylingManifest` gain only optional members. `CascadeProblem` may gain new kinds (union members), and every kind keeps
`readonly kind: string` and `readonly message: string`. So callers end a switch with a default branch that prints
`message`, and a minor release may report problems that an earlier release did not find. A check of the library's own
sublayer order is the first planned kind.

The statement it reports keeps every top-level layer it found, in the order found, and moves only the library's layer:
right after the `after` anchor that comes last in that order, or right before the first `before` anchor when no `after`
anchor is declared. When the declared anchors are themselves out of order, it reports no statement, and the message says
so. The documentation prefers the statement written by the application, which knows its own layers; a library that wants
to ship its documented statement as a file, such as `layers.css`, writes that file itself.

## Alternatives

- **Hand-written documentation of the surface.** Drifts from the code; a snapshot of a generated file does not.
- **The artifact in every build.** WyW gives artifacts to nobody but its metadata files, so a build without them would
  make it for nothing.
- **Lists of values beside lists of selectors**, as in the first design: a reader has to pair them. The same holds for a
  list of the parts that carry a mark, beside the list of parts.
- **Names of a theme's properties without their values**, as in the first design. A test of the contrast of a theme
  needs the values, and a condition added to such an entry later would leave older readers with an entry that reads as
  unconditional.
- **The class for `createTheme()`, and the selector for every global theme.** `acme-dark` and `.acme-dark` would be one
  target with two spellings, and a reader that looks for the class would miss the entries of the other.
- **The path of the module in an entry.** A move of a file would change the public description of the library. The
  errors name the modules.
- **Two entries for a property that two calls set on one target.** Right only for an application that loads one of the
  two, and the file cannot say which.
- **A theme without the properties of internal contracts.** A value that refers to one could not be resolved, and
  nothing would say why. A reader tells them by their absence from `variables`.
- **Comparing repeated inputs and merging equal ones.** Works on a fresh build, but after a watch rebuild some copies
  are stale, and the comparison reports conflicts that are not there; taking one build's metadata is exact.
- **Kinds of custom properties with fixed rules.** Libraries name these groups differently and draw the lines
  differently. A free `category` gives reference docs their headings, and `declaredOn` lets each library state where
  it declares a property.
- **A fixed rule for where a custom property may be declared**, such as only on the part that reads it. A part may set
  a property for its descendants, and a rule in one part's styles may set it on another part. The policy stays with the
  library.
- **One owner per part and state.** A state placed by two modules would be an error. A block's parts and states may come
  from several modules or packages, and the states placed on a part form a union.
- **The Custom Elements Manifest's names for the lists.** Its `cssParts` are `part` attribute names reached with
  `::part()`, its `cssStates` are custom states of a custom element, and its `cssProperties` belong to one element; it
  has no package-level property list (schema 2.1.0). Here parts are readable classes, states are selectors on part
  elements, and `variables` is package-wide. A list cannot be renamed within format version 1.
- **Selectors that readers build from an attribute and its values.** A later state form or variant option that writes
  another string would print a wrong selector in every older reader, with no error, because readers ignore the fields
  they do not know. Copying the strings keeps them right.
- **Built-CSS checks in dx-styles.** They depend on the library's pipeline (minifiers rewrite layer statements), so
  dx-styles documents them and leaves them to the library.
- **Anchors as a build option.** No build step would read them, and the library would write them a second time for
  the diagnostics.
- **Options that ignore unknown keys.** A misspelled `anchors` would turn the order check off without a word, and a key
  that a later minor adds would change what an accepted call does.
- **A diagnostics probe that inserts a test stylesheet**, to measure the order or to detect layer support. Exact, but
  it changes the page it inspects; reading the stylesheets is enough to find the order, and the CSSOM classes are
  enough to detect support.
- **Reading the application's statement as one rule.** Minifiers split a long statement into several, and on a
  Tailwind CSS v4 page Tailwind's own `@layer properties;` may come first, so the check replays the first declaration
  of each name instead.

## Evidence

The results come from runs made and sources read while this record was written; the tests, merged or to come, repeat
them. Each item names the test that shows it, or says that the implementing pull request adds it. A browser result
names the engines that ran it, out of Chromium 160, Firefox 162 and WebKit 27.2.

- `test/manifest.test.ts` builds a kit with the CLI and with a Vite library build: one text from both, and JavaScript
  and CSS equal to those of a build without metadata, in which the calls make no artifact. It shows each row of the
  format and each error above.
- The fixture library of `test/consumer-harness.test.ts` collects its manifest from its own build with the packed
  package. The file is committed, `test/consumer-harness/acme/styling-manifest.json`, and holds the format: within
  `version: 1` a later release may add to it, and never change or remove. A recipe over parts has joined it without
  another change. It has no `extension` and no `sublayer`, which `test/manifest.test.ts` holds.
- `test/browser/variant-attributes.test.ts` writes the CSS of an application with the selectors of `recipes`, and each
  rule applies where the kit's variant does; checked in Chromium. `test/manifest.test.ts` compares each selector with the
  classes that the recipe gives, for each value of each axis.
- Pseudo-elements, for the facts under Follow-up: a part named `Label` matches `::part(Label)` and not `::part(label)`,
  a `:before` rule styles `::before` and reads back as `::before`, and `::BACKDROP` reads back as `::backdrop`; checked
  in Chromium, Firefox and WebKit. Whitespace at an argument's ends is dropped (`select::picker( select )` reads back as
  `select::picker(select)`); checked in Chromium and WebKit. `test/browser/fit/pseudo-elements.test.ts` shows it.
- Tailwind CSS v4 writes `@layer properties;` above the application's statement when a utility in use needs one of
  its registered properties, and its own statement where its import is. `test/browser/check-cascade.test.ts` compiles
  three such pages with Tailwind CSS 4.3.5 and reads their order in the browser; checked in Chromium.
- The Custom Elements Manifest (schema 2.1.0) puts `cssProperties`, `cssParts` and `cssStates` on each custom element
  and has no package-level property list. No test: read in its schema.
- Run-time declarations: dx-styles' own `assignVars()` writes inline declarations. No build sees them, so
  `declaredOn` says nothing about them.
- Test DOMs: jsdom 31 applies layered rules in computed styles; jsdom 26.1 to 30 keeps them in its CSSOM but ignores
  them in computed styles; happy-dom 21 drops them. `test/jsdom/check-cascade.test.ts` shows it for jsdom 26.1.0,
  27.2.0, 30.1.3, 31.0.1 and 31.3.0, and `test/check-cascade-happy-dom.test.ts` for happy-dom 21.0.4.

Prior art:

- Theme entries: by default MUI writes a theme's dark scheme as a `prefers-color-scheme` block on `:root` in the
  stylesheet that holds its light values, which is one call per selector here; Prime assembles one dark theme from
  per-component fragments with disjoint variables, which global themes on one selector, one per module, reproduce.
- Run-time declarations: a primitive's documented per-component names are declared inline on its content over its
  internal positioning names (Radix's `--radix-select-*` over `--radix-popper-*`).

## Consequences

- Libraries whose build writes WyW metadata get the manifest; for other integrations it waits on WyW, or comes from a
  metadata-only pass of WyW's CLI. Builds without metadata do no extra work.
- A library that builds more than once into one folder points the collector at one build's metadata.
- The manifest is deterministic: sorted lists, no paths, no line numbers and no values that depend on a machine.
- Within one `version` the format changes only by added fields and enumerated values; a release that adds one changes the
  regenerated file of the libraries that have such entries, and its changelog says so. A reader checks `version`: one
  written for version 1 keeps reading every file of version 1, and stops at another.
- A page finds the properties of a component by the prefix of a contract or by `declaredOn`. A library that uses neither
  gets a list by `category`, until the file says which part reads a property.
- A field that goes away breaks its readers, so one is added only with a reader. A library that needs one more fact reads
  WyW's metadata until then.
- Two packages that extend one block record their own parts and placements. A clash between a base and a package built
  on it surfaces at that package's next build; a clash between two packages that do not build on each other surfaces
  where an application composes their extensions.
- The diagnostics depend only on the cascade option and ship with it, in the same release. Both are in the repository
  (the option since [dx-styles/dx-styles pull request 75](https://github.com/dx-styles/dx-styles/pull/75)), and two of
  the option's build errors name `checkCascade()`, so the first 2.0 prerelease has both. In a test DOM
  without layer support the diagnostics report nothing.

## Verification

- The artifact of each call, and none without metadata; the CSS and the JS of a kit with and without it.
- The collector: one text for Vite and the CLI, for any order of the files and for renamed ones, with a pair of names
  whose code-point order differs from the locale's; an extension with and without its block; the forms of one state; the
  conditions, the numbers, the empty and the `!important` values of themes; recipes with and without variant attributes,
  over the parts of the library and of another one, and each selector against the element; every error with both
  modules; two inputs with one source, inputs without a declaration and inputs of another form.
- The committed manifest of a fixture library, collected with the packed package.
- Diagnostics in Chromium, Firefox and WebKit for each misordered case, a cross-origin stylesheet, adopted
  stylesheets, `@import … layer()`, a shadow root, a dotted layer, a layer declared only inside an unmatched `@media`
  and an application statement that a minifier split; three Tailwind CSS v4 pages (Tailwind's `properties` layer
  first, then the application's statement, then the libraries: nothing reported; no `properties` layer: nothing
  reported; the statement below Tailwind's import: a wrong order, with `properties` kept first in the statement to
  write); a test that it writes nothing. On Node, jsdom 26.1, 27.2, 30.1, 31.0 and 31.3, each with and without a
  `matchMedia` stub, with a document and with a shadow root as `root`: a report only where the detection passes, never
  a throw with valid options. Without a DOM, and in happy-dom with a layered stylesheet: unsupported, no problems,
  nothing printed. A `TypeError` for an unknown key, an unknown key of `anchors`, another `output` and a spread
  `cascade` configuration, each also without a DOM.

## Follow-up

- **Facts about rules**, designed and not built: for each custom property the parts that read it (`readBy`) and declare
  it (`declaredBy`), and the uses that name no part (`unattributed`); for each part the files that style it and the
  states that its rules use; every `!important` declaration with its property and subject. `readBy` comes first: a
  library whose contracts follow neither the names of its blocks nor `declaredOn` cannot say today which part reads a
  property. The rules in WyW's metadata hold what these facts need, so they cost builds without metadata nothing.
  - A declaration belongs to the subject of its rule's selector: the last compound, after `&` and nesting are resolved,
    which is the element that receives it. It is attributed to each part whose class appears there outside `:not()` and
    `:has()`. The classes that a recipe over parts generates for a slot stand for the part of the slot. The class of a
    `css()` call names no part, since the build cannot know which element gets it. A property read in the value of
    another custom property is read where that one is declared.
  - An item for a pseudo-element names it: `::`, the name in lowercase and the argument as written, without whitespace
    at its ends (`::picker(select)`; `::part(Label)` keeps its case), chained ones joined. A one-colon form of CSS 2 is
    written with two colons. A pseudo-class after a pseudo-element is not part of it.
  - None of the following is a fact: declarations in hand-written stylesheets, declarations made at run time, reads by
    script, or a `var()` inside an inline style. An empty `readBy` does not mean unused.
- **Warnings** on these facts, and an option `strict` that makes the first an error: a declaration of a property where
  its `declaredOn` list does not allow it, a state on a part that no selector of the library uses, and a part that no
  rule styles. An option `exclusiveStates`, for one writer per state. The options are closed, so that a misspelled one
  throws, and a problem has a `kind`, a `message` and its files.
- Fields without a reader yet, each of which can be added without a break: the modules of a declaration and the bindings
  of recipes, the dx-styles release that wrote the file, the layer and the sublayers of the build, `description`,
  `stability` and `deprecated` of blocks, parts, states and themes, internal blocks and an option that lists them, the
  regular properties of themes, a JSON schema, data of the library's own, properties scoped to one block, the names of
  extensions, key paths of contract leaves, part names for web components, and references to sibling manifests.
- An export to the Custom Elements Manifest.
- A WyW proposal to write metadata files from more integrations
  ([wyw-in-js/wyw-in-js issue 546](https://github.com/wyw-in-js/wyw-in-js/issues/546)).
- Diagnostics: a check of the library's own sublayer order, and dependent layers checked together as one group.
