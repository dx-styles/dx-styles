# Styling manifest and cascade diagnostics

Status: Proposed (2026-12-23).

Amended: 2026-12-23, with the diagnostics, which are now in the repository: the DOM of Angular's server rendering is
checked, the Evidence names the tests of the diagnostics, and an argument that no check can use is a `TypeError`.

Amended: 2026-12-24, with `defineParts()`: two states on one attribute are an error only on one part, as the record on
parts and states says.

## Context

A library's public styling surface (parts, states, variant attributes, custom properties, themes, layers) should be
described in one machine-readable file, generated from its dx-styles declarations, so that reference documentation and
snapshot tests are built from it and a rename shows up as a diff. Nothing in dx-styles 1.7 produces it.

The file also has to say where the library uses each custom property: which part reads it, and so where an application
sets it, and which parts declare it. The recipe slot that holds a rule does not answer that: a nested rule in one
part's styles can declare a property on another part's element, such as a rule in a select's root styles that sets a
property on the trigger while the select is open. Only the rule's selector names the element that receives a
declaration.

The file is a contract that libraries commit and compare, and that other tools read: documentation generators,
catalogs, editors. Its format has to be exact: which entry is which, in what order, and what a reader does with a field
it does not know. Tools that document web components already read the Custom Elements Manifest, and the file can share
its fields for custom properties.

Parts, readable classes, states and variant attributes select elements in the tree that holds the library's
stylesheet: the document, or a shadow root into which the library's built CSS is adopted. They do not cross a shadow
boundary. A custom element that renders its own shadow root publishes `part` names, states of its host (attributes,
classes or custom states, matched from inside as `:host(...)`) and properties scoped to one element, which 2.0 does not
model. A custom state of an element that carries a part class is an ordinary selector state (`:state(checked)`). In a
build that keeps `:dir()`, `$rtl` mirrors elements inside a shadow tree by their own directionality. Vite 8's default
production build rewrites `:dir()` into `:lang()` selectors, which follow the language, not the direction (see the
record on parts and states). A host form comes with host-rooted blocks. A library of such custom elements builds its
global CSS (tokens, themes, layers) and any light-DOM components on 2.0; host forms, part names, unprefixed properties
scoped to one element, and a per-module stylesheet for shadow roots are follow-ups.

Separately, a layered library depends on the application's layer order, which no build can see: the application writes
it, and a wrong order shows only in the browser.

This record uses terms that the others define: the `cascade` option, sublayers, trailing layers and the published
`"dx-styles".layers` field (the record on cascade layers); contracts, leaves and `declaredOn` (the record on custom
property contracts); theme calls (the record on themes); parts, part handles, private slots, states, extensions,
compositions, variant attributes and `$rtl` (the record on parts and states).

## Decision

### Manifest

- When the build writes WyW metadata (`outputMetadata`), every processor that declares surface or emits rules pushes a
  `dx-styles:manifest` artifact next to `dx-styles:explain`, and WyW writes both into its metadata files (the WyW CLI
  and Vite integrations write these files). The facts per declaration need each rule's resolved selector, so
  processors compute them only then: a build without metadata does no extra work, and its CSS and JS are the same. A
  library that builds several times turns `outputMetadata` on only in the build whose metadata the collector reads.
- `collectStylingManifest(inputs, options)` from `dx-styles/manifest` reads the metadata of one build, merges the
  artifacts, attributes the rules' declarations to parts, sorts the lists, checks the package across files and returns
  the manifest with its warnings. The library writes the manifest, snapshots it, and may publish it with its package. A
  package that publishes it exports it at the fixed subpath `./styling-manifest.json`, so a tool finds it at
  `<package>/styling-manifest.json`.
- The collector's options are closed. An unknown option key throws a `TypeError` that names it and the known keys,
  before any input is read. So a misspelled `strict` stops the run instead of giving a non-strict one.
- The inputs come from one build. A library that builds into one folder more than once, such as an ESM and a CommonJS
  build, has a metadata file per build for each module. The library passes the files of the build that has every
  module, and two inputs with the same source file are an error that names both. The collector does not compare their
  content: after a watch rebuild, some copies are stale, and a comparison would report conflicts that are not there.
- `dx-styles/manifest/schema.json` defines format version 1 (see "Format").

Content:

- `version` and `generator`, the version of the format and the dx-styles release that wrote the file, and the cascade
  option: the layer and its sublayers, or `null` without the option;
- blocks and parts: the class of each part, the files that declare each block, part and state and the files that style
  each part, stability, deprecation, description, the states placed on each part (form, attribute or selector, values
  with the selector of each value, files, stability, deprecation, description), and the states used in the library's
  selectors;
- recipes with parts: the block, the declaring file and the name the recipe is bound to, and per axis the values and
  the default; for a recipe that declares variant attributes, also the parts that carry them, and per axis the
  attribute and the selector of each value; private slots are not listed;
- custom properties: name, contract, naming, `category`, default, stability, deprecation, description, where the
  library may declare it (`declaredOn`), the parts that read it (`readBy`) and declare it (`declaredBy`), and the uses
  that name no part (`unattributed`);
- themes: class or selector, named or hashed, sublayer, description, stability, deprecation, declaring files, and every
  variable and property that the theme declares, also inside its at-rule blocks;
- every `!important` declaration with its property, its block and part (or none), its subject and its source file,
  theme rules included;
- `vendor`, left empty for the library's own data.

The cascade option is recorded as the layer and its sublayers only. The chain of layers that a library built on another
follows lives in its `package.json`, in the published `"dx-styles".layers` field, so the manifest has no field for it.

A theme entry records no condition. Readers read its lists of variables and properties as "declared by this theme,
under some condition or none", since a name may be declared only inside an at-rule block. So the manifest cannot show
where a value applies without a condition. A docs table that lists the themes setting a property also prints each
theme's description, and a check that every contract leaf without a default gets a value outside any condition cannot
be built on these entries.

A custom property's descriptive fields follow the `cssProperties` items of the Custom Elements Manifest in name, type
and meaning: `name` (with the leading `--`), `default` (a string, the CSS text of the default), `description`, and
`deprecated` (`true`, or a message that names the replacement). An export to that format maps them one to one. There
is no `syntax` field yet.

`category` is the heading under which reference docs list the property; dx-styles gives it no meaning, and it is
independent of the contract's groups. It is a free, non-empty string, set on the contract or on a leaf. `stability`
has two values, `experimental` and `stable`, and `deprecated` is separate. Lifecycle words map onto them: alpha, beta,
preview, labs, draft and prototype are experimental; ready, active and public are stable; a name that is not documented
is internal, which is not a stability value. Descriptions and lifecycle fields come from the declarations
(`$description` on a contract leaf, `description` on parts, states and themes), and they appear only on entries that
the package declares, only when declared. On a block or part that another package declares, an absent `stability`
means "not stated here", not `stable`.

`declaredOn` lists where the library's dx-styles rules may declare the property: the rules that `css()`, recipes and
theme calls emit in the build whose metadata the collector reads. A part allows rules whose subject is that part; a
declaration on a pseudo-element of that part counts as on the part. `"themes"` allows `createTheme` and
`createGlobalTheme`. An empty list allows none. No list means no check, and there is no implicit root: a library that
declares the property at a block's root lists the root. The list says nothing about values set at run time or about
who else sets the property, and an empty list does not mean "set by applications". It binds the rules of the
contract's own package: a library built on another that sets one of its base's properties is a consumer. Its items are
`"themes"` or a part, written `{ "block": "…", "part": "…" }`.

Internal blocks (readable classes outside the public surface), their extensions and internal contracts are left out;
`includeInternal: true` adds them, flagged as internal. Without it, a declaration attributed only to internal parts
counts as unattributed. The option decides only what the manifest lists: the checks across files run over internal
blocks and contracts either way, so two internal contracts that give one custom property name are an error with or
without it. The manifest lists what the library's declarations declare: hooks that the library writes by hand and no
part declares (a class added with `cx`, or named in a `:global()` rule) appear only as selector strings, or not at all.
`variables` holds custom properties that are not scoped to an element; if properties scoped to one block come later,
they go into a list in that block's entry. The manifest holds paths relative to the package and no line numbers, so an
edit that moves lines does not change the file. Moving a declaration to another file, or renaming the binding of a
recipe, does change it: files and bindings identify entries (see "Format").

Part of the entries of a toolbar block `acme-toolbar`, whose root sets the spacing of its items, and of the popup of a
select block `acme-select`, with a state that has values:

```json
{
  "name": "--acme-toolbar-gap",
  "contract": "acme-toolbar",
  "declaredIn": "src/toolbar/contract.ts",
  "naming": "readable",
  "category": "Spacing & Sizing",
  "default": "4px",
  "description": "Space between the items of a toolbar.",
  "declaredOn": [{ "block": "acme-toolbar", "part": "root" }],
  "readBy": [{ "block": "acme-toolbar", "part": "item" }],
  "declaredBy": [{ "block": "acme-toolbar", "part": "root" }],
  "unattributed": []
}
```

```json
{
  "name": "side",
  "kind": "valued",
  "attribute": "data-side",
  "values": ["top", "bottom", "left", "right"],
  "selector": ":is([data-side=\"top\"], [data-side=\"bottom\"], [data-side=\"left\"], [data-side=\"right\"])",
  "valueSelectors": [
    { "value": "top", "selector": "[data-side=\"top\"]" },
    { "value": "bottom", "selector": "[data-side=\"bottom\"]" },
    { "value": "left", "selector": "[data-side=\"left\"]" },
    { "value": "right", "selector": "[data-side=\"right\"]" }
  ],
  "declaredIn": ["src/select/parts.ts"]
}
```

A library built on another (`northwind` on `acme`) that extends one of the base's blocks gets an entry for that block
with `declaredIn: []`. It holds only the parts and the placements of states that the downstream declares, with no other
block-level field. A base part in it carries its key, its class as the published handle gives it, `declaredIn: []`, the
downstream's placements, the files that style it and the states its rules use, and no descriptive field. Each library
publishes its own manifest at `./styling-manifest.json`. A tool that joins the downstream's manifest to its bases'
manifests resolves the manifest of each library it reads by that library's package name,
`<package>/styling-manifest.json`: the downstream, the bases that it lists in its `peerDependencies` (or
`dependencies`), and in turn theirs. The published `"dx-styles".layers` chain holds layer names, not package names, so a
tool finds no manifest through it. It reads each library's chain from that library's `package.json` to order the
libraries, and the last entry of a library's own field is its own layer. An application that documents both merges the
two files and takes the order between the libraries from its own layer statement, or from the libraries' published
`"dx-styles".layers`. Extensions are not entries of their own, and the 2.0 manifest does not record their names; a
composition adds no entry.

### Format

- **Identity.** A block is identified by its name; a part by its block and key; a state of a part by block, part and
  state name; a recipe with parts by its block, its declaring file and the name it is bound to, since recipes take no
  name; a custom property by its name, and its contract by prefix and declaring file; a theme by its class, and a
  global theme by its selector and sublayer; an `!important` entry by source file, subject and property; an item of
  `readBy` or `declaredBy` by block, part and pseudo-element; an `unattributed` item by source file and subject.
- **Provenance.** A block, a part and a state on a part carry `declaredIn`, a list of files: the file of the
  declaration (`[]` for a block or part of another package), and for a state the files of every declaration that
  places it on that part. A recipe and the contract of a custom property carry one file, which is part of their
  identity. No entry names an owner module.
- **Bindings.** The name a recipe is bound to is WyW's display name of the call: a variable name, an object property
  key or a JSX element name. Without one, WyW falls back to the file name and an index, which moves when a call is
  added above it; a recipe with parts then fails the build and asks for a variable or a property. Two recipes of one
  block under one name in one file are an error that asks for distinct names.
- **Duplicates.** Entries with one identity merge when every field except the provenance lists is equal, and the lists
  are joined. Two that differ are an error that names both declarations. Global themes on one selector and sublayer
  share one entry, with the variables, properties and files of all of them; where they give a description or a
  lifecycle field, the values must agree. A property, custom or not, that two of them declare is an error, in their
  rules or under any at-rule block: no order between calls is promised, an at-rule adds no specificity, and conditions
  overlap, so the later rule would win without a word. The error names three ways out: one call for the base values
  and the conditioned ones, a selector of its own that outranks the other, or a later sublayer.
- **Order.** Every list is sorted by identity, in code-point order of the strings, except the lists whose order is
  declared, which keep it: values and their selectors, `declaredOn`, the parts that carry variant attributes, and the
  sublayers. The locale's collation would sort differently on another machine, and a committed snapshot would change
  with it. Themes list class entries first, by class, then global themes, by selector and sublayer.
- **Selectors are copied.** A state's `selector` is the condition that its handle appends after `&`: for a state with
  values, the condition that matches any declared value. Such a state also carries `valueSelectors`, one condition per
  value in declared order, and a variant entry with an attribute carries, per value, the condition that the attribute
  written for that value matches on a carrying part. Readers copy these strings and never build a selector from an
  attribute and its values, so a later form of state or variant whose strings differ reads right in every reader. The
  list keeps the declared order, which an object keyed by value would lose: JavaScript puts integer-like keys first.
- **Open format.** The manifest is informational: no dx-styles API reads it. Readers ignore fields they do not know
  and keep values of enumerated fields that they do not know as strings, and the published types are open in the same
  way, so a typed reader ends a switch with a default branch. Within 2.x, `version` stays `1`, fields are only added,
  and enumerated fields may gain values; a breaking change of the format is version 2, in a major release.
- **Schema.** Every object that dx-styles writes has `additionalProperties: false`, so a field written by mistake fails
  dx-styles' own tests; `vendor` is free. A tool that validates the file uses the schema of the release that
  `generator` names, or of a later 2.x release.
- **Problems.** Each check below reports problems under one kebab-case code, their `kind`. A problem has a `kind`, a
  `message` and the sorted `files` of the declarations it names, and a kind may add fields of its own. The collector
  returns the warnings and throws one error that lists every error it found; two inputs with the same source file stop
  it before any other check. An unknown option key is not a problem, since a problem names input files: it throws a
  `TypeError` before any input is read (see "Manifest"). Callers end a switch on `kind` with a default branch that
  prints `message`, since a minor release may add kinds.

### Attribution

For each declaration, the build takes the subject of its rule's selector: the last compound, after `&` and nesting are
resolved, which is the element that receives the declaration. A selector list gives one subject per selector.

- In a recipe with parts, the classes that the recipe generates for a slot stand for that slot's part; a private slot
  stands for none.
- The declaration is attributed to each part whose class appears in the subject. Classes inside `:not()` and `:has()`
  do not count: they describe exclusions and other elements.
- A declaration whose subject names no part is `unattributed`; the manifest keeps its subject and source file.

When the last compound is followed by pseudo-elements, that compound is the subject, the originating element. The
`readBy` and `declaredBy` items then carry `pseudoElement`: the pseudo-elements after that compound, each written as
`::`, its name in lowercase and its argument as written, without whitespace at its ends and with each run of
whitespace inside it written as one space (`::picker(select)`; `::part(Label)` keeps its case, since part names are
case-sensitive), chained ones joined (`::before::marker`). A one-colon form of CSS 2 (`:before`, `:after`,
`:first-line`, `:first-letter`) is written with two colons. A pseudo-class after a pseudo-element is not part of the
field (`::scroll-marker:target-current` gives `::scroll-marker`) and never counts as a state of the part. The field is
left out when the subject has no pseudo-element, and it is never empty. It is part of the item's identity, sorted in
code-point order, and an item without it comes first among the items of its part. Every item names a part that has an
entry in the same file; for a part of another package, that is its entry with `declaredIn: []` (see "Manifest"). An
`!important` entry keeps the pseudo-element in its subject. A part's used states are those found in the originating
compound only. Subjects are read before stylis's prefixer runs, so `::placeholder` is recorded once.

So a rule in the select root's styles that declares a property on the trigger is the trigger's, whichever slot holds
it, and a `css()` rule needs no slot: a nested key that names a part's class is attributed to that part. A `:global()`
rule is attributed the same way, so a library that styles markup rendered without its JavaScript through rules in
`":global()"` blocks keyed on its part selectors gets the same facts. Declarations on a `css()` class itself are
unattributed, because the build cannot know which element gets that class; a library that wants them attributed moves
them into the part's slot or names the part in the selector. A custom property read in the value of another custom
property is read where that one is declared, which is also where an application sets it. Theme rules are not
attributed; their entries list what they declare.

A part uses a state when a compound that stands for the part holds the state's condition, also inside `:not()`. A state
written with classes is recognized by a class that its selector holds outside `:not()`: among the states that one part
sees, no two share such a class.

These facts come from the rules that `css()`, recipes and theme calls emit in the build whose metadata the collector
reads. None of the following is a fact: declarations in hand-written or generated stylesheets; declarations made at
run time (inline styles from `assignVars()`, `setVar()` or `style.setProperty()`, by the library or by a primitive it
wraps, and stylesheets that a script creates); reads by script (`getComputedStyle`) or by a `var()` inside an inline
style. An empty `readBy` does not mean unused.

### Checks across files

Errors. Where two declarations meet, the error names both and their files:

- two inputs with the same source file, thrown before any other check;
- inputs built with two different `cascade` options;
- a block declared twice, or one part key declared by two declarations of one block;
- one state name of a block, or one local state of a part, with two different definitions; repeats that give the same
  selectors merge, and descriptions and lifecycle fields count only when both declarations give them;
- two states of one part on one attribute, local ones included, unless both list their values and the two lists share
  none;
- two parts with one class, compared ASCII case-insensitively; a part class that needs escaping or has the shape of a
  generated atomic class; a class in a state's selector that equals a part class, or that another state of the block
  also holds outside `:not()`, with a part's local states compared only with the states its declaration sees and with
  that part's other local states, never with another part's; a theme name equal to a part class or to a state's class;
- a class, description or lifecycle field set on a part by a declaration that does not declare the part;
- two named themes with one name; a property that two global themes on one selector and sublayer declare; merged
  themes whose descriptions or lifecycle fields differ;
- one custom property name from two contracts among the inputs, internal ones included, whatever `includeInternal`
  says;
- a part whose readable class two recipes emit; the message names the ways out: a local state of that part, or a
  variant axis of the slot recipe that targets it;
- two recipes that write one attribute on one part, or a variant attribute equal to the attribute of a state of a part
  that carries it;
- any other two entries with one identity that differ (see "Format").

With `exclusiveStates: true`, a state name that two declarations of one block define, even alike, and a state that two
declarations place on one part, are errors too: a library that wants one writer per state turns it on.

Warnings; `strict: true` turns the first into an error:

- a declaration of a custom property where its `declaredOn` list does not allow it: on a part that the list does not
  name, on no part, or in a theme call when the list lacks `"themes"`;
- a state placed on a part that no selector of the library uses;
- a public part that no rule styles, which is allowed: a part can be a hook for applications only.

Beyond these checks, where a custom property may be declared is the library's policy: dx-styles records the facts,
and the library's own checks read them from the manifest.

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

The report has room to grow. Callers build the options of `checkCascade()` and of the collector, which are closed and
gain only optional members within 2.x: a key that a minor adds was a `TypeError` before, so it changes no call that an
earlier release accepted. Only dx-styles builds the report and its problems. Within 2.x, `CascadeReport`, each
problem object, `StylingManifest` and its entry types gain only optional members. `CascadeProblem` may gain new kinds
(union members), and every kind keeps `readonly kind: string` and `readonly message: string`. So callers end a switch
with a default branch that prints `message`, and a minor release may report problems that an earlier release did not
find. A check of the library's own sublayer order is the first planned kind.

The statement it reports keeps every top-level layer it found, in the order found, and moves only the library's layer:
right after the `after` anchor that comes last in that order, or right before the first `before` anchor when no `after`
anchor is declared. When the declared anchors are themselves out of order, it reports no statement, and the message says
so. The documentation prefers the statement written by the application, which knows its own layers; a library that wants
to ship its documented statement as a file, such as `layers.css`, writes that file itself.

## Alternatives

- **Hand-written documentation of the surface.** Drifts from the code; a snapshot of a generated file does not.
- **Attributing a declaration to the slot that holds it.** Simpler, but a nested rule in one slot often declares on
  another part's element, and `css()` rules have no slot.
- **Manifest facts in every build.** The facts need the resolved selector of every rule, a cost that builds without
  metadata would pay for nothing.
- **Comparing repeated inputs and merging equal ones.** Works on a fresh build, but after a watch rebuild some copies
  are stale, and the comparison reports conflicts that are not there; taking one build's metadata is exact.
- **Kinds of custom properties with fixed rules.** Libraries name these groups differently and draw the lines
  differently. A free `category` gives reference docs their headings, and `declaredOn` lets each library state where
  it declares a property, with one warning.
- **A fixed rule for where a custom property may be declared**, such as only on the part that reads it. A part may set
  a property for its descendants, and a rule in one part's styles may set it on another part. dx-styles records the
  facts and warns on the list that the library gives; the policy stays with the library.
- **One owner per part and state.** Each part and state would name the one module that declared it, and a state placed
  by two modules would be an error. A block's parts and states may come from several modules or packages, and the
  states placed on a part form a union. The manifest records the files of every declaration that places a state, and a
  library that wants one writer per state turns on `exclusiveStates`.
- **The Custom Elements Manifest's names for the lists.** Its `cssParts` are `part` attribute names reached with
  `::part()`, its `cssStates` are custom states of a custom element, and its `cssProperties` belong to one element; it
  has no package-level property list (schema 2.1.0). Here parts are readable classes, states are selectors on part
  elements, and `variables` is package-wide. A list cannot be renamed within format version 1.
- **Selectors that readers build from an attribute and its values.** A later state form or variant option that writes
  another string would print a wrong selector in every older reader, with no error, because readers ignore the fields
  they do not know. Copying the strings keeps them right.
- **Conditions on theme entries.** A field would freeze a name and a type that typed conditioned values may need
  later, and merged calls have no order to record. A theme whose condition matters says so in its description; a
  breakdown per condition can come later.
- **Internal blocks in the manifest by default.** Internal classes often have no styles, and a library that checks
  that every listed part is styled would have to filter them out.
- **Built-CSS checks in dx-styles.** They depend on the library's pipeline (minifiers rewrite layer statements), so
  dx-styles documents them and leaves them to the library.
- **Anchors as a build option.** No build step would read them, and the library would write them a second time for
  the diagnostics.
- **Options that ignore unknown keys.** A misspelled `strict` would give a non-strict run, a misspelled `anchors`
  would turn the order check off without a word, and a key that a later minor adds would change what an accepted call
  does. Reporting an unknown option as one of the collector's problems was weighed too, but a problem names input
  files, and an option comes from none.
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

- Two readers that build on the format, a reference-docs table and an export to the Custom Elements Manifest's
  `cssProperties`, ran on version-1 files written by hand for a library and a library built on it. Three rules of the
  format come from those runs: a block entry records where the block is declared, a state or a variant records one
  selector per value, and descriptive fields appear only where they are declared. Both readers then read, unchanged,
  files with pseudo-element items and with themes whose at-rule blocks declare names that their rules do not. The docs
  table's list of properties per block did not print the pseudo-element, so it named a part twice, or named the part
  for a property read only on its pseudo-element; and the table listed a theme as setting a property that it sets only
  under reduced motion. To come: the implementing pull request adds it.
- Pseudo-element items: a part named `Label` matches `::part(Label)` and not `::part(label)`, a `:before` rule styles
  `::before` and reads back as `::before`, and `::BACKDROP` reads back as `::backdrop`; checked in Chromium, Firefox
  and WebKit. Whitespace at an argument's ends is dropped (`select::picker( select )` reads back as
  `select::picker(select)`); checked in Chromium and WebKit. The test records what a browser does with
  `select::picker-icon:hover` and expects no result, since no rule of the format rests on it: in Chromium and WebKit
  `CSS.supports()` answers false, and inserting a rule with it throws a `SyntaxError`. Sorting with `localeCompare` or
  `Intl.Collator` puts `::picker-icon` before `::picker(select)` in every locale tried, `en` and `da` among them,
  against code-point order. `test/browser/fit/pseudo-elements.test.ts` shows the browser results. To come: the
  implementing pull request adds the tests of the items' written forms and of their order.
- Tailwind CSS v4 writes `@layer properties;` above the application's statement when a utility in use needs one of
  its registered properties, and its own statement where its import is. `test/browser/check-cascade.test.ts` compiles
  three such pages with Tailwind CSS 4.3.5 and reads their order in the browser; checked in Chromium.
- The Custom Elements Manifest (schema 2.1.0) puts `cssProperties`, `cssParts` and `cssStates` on each custom element
  and has no package-level property list. To come: the implementing pull request adds the schema check.
- Run-time declarations: dx-styles' own `assignVars()` writes inline declarations. No build sees them, so
  `declaredOn` says nothing about them. To come: the implementing pull request adds it.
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
- The manifest is deterministic: identified entries, sorted lists, paths relative to the package, no line numbers, no
  machine-dependent values.
- Within 2.x the format changes only by added fields and enumerated values; a release that adds one changes the
  regenerated file of the libraries that have such entries, and its changelog says so. A reader written for 2.0 keeps
  reading later files.
- A library that checks where its custom properties are declared writes those declarations where a part's class names
  the element: in the part's slot, or in a selector that names the part. Declarations made at run time stay outside
  the manifest.
- Important declarations reverse the order of layers, so a library that moves its CSS into a layer reviews each entry
  of the `!important` list. A library built on another reads its base's published manifest (`importantDeclarations`:
  `property` and `subject`) for what it cannot override on the base's own elements, since a base's `!important` beats
  every declaration of the libraries built on it there.
- Two packages that extend one block record their own parts and placements. A clash between a base and a package built
  on it surfaces at that package's next build; a clash between two packages that do not build on each other surfaces
  where an application composes their extensions.
- The diagnostics depend only on the cascade option and ship with it, in the same release. Both are in the repository
  (the option since [dx-styles/dx-styles pull request 75](https://github.com/dx-styles/dx-styles/pull/75)), and two of
  the option's build errors name `checkCascade()`, so the first 2.0 prerelease has both. The manifest comes in a later
  2.0 prerelease, after parts. In a test DOM without layer support the diagnostics report nothing.

## Verification

- Artifact snapshots per processor; with metadata off, no facts are computed, and the CSS, the JS and the explain
  artifact are unchanged; build time with and without metadata.
- Attribution: a rule in one part's styles that declares on another part's element, a part that sets a property for
  its descendants, a slot's own rules, `css()` rules, `:global()` rules, a declaration on an element that is no part,
  classes inside `:not()` and `:has()`, a pseudo-element of a part, and an `!important` declaration in a theme.
- The collector: an unknown option key, a `TypeError` before any input is read; a library built more than once into
  one folder, read from one build, and the error for two inputs with one source; equal entries merged and every error
  with its code and two files; every warning, and with `strict: true` the declaration warning as an error while the
  other two stay warnings; a block of another package; a block without a root; selectors per value for states and
  variant axes, numeric values included; a reader of a hand-written entry with a field added later; the same output
  for any file order and under two locales; pseudo-element items in their written forms, with a pair whose code-point
  order differs from the locale's order checked against an expected file; descriptions; internal blocks with and
  without the option, and two internal contracts that give one name, an error either way; schema validation, with a
  field outside the schema failing.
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

- A WyW proposal to write metadata files from more integrations
  ([wyw-in-js/wyw-in-js issue 546](https://github.com/wyw-in-js/wyw-in-js/issues/546)).
- Documentation: the manifest, the glob of one build's metadata, its snapshot test, the reader rules, a policy check
  written on its facts, publishing the manifest at `./styling-manifest.json`, and an export to the Custom Elements
  Manifest; diagnostics, called in development builds after hydration.
- Later fields, each added without a break: properties scoped to one block, the names of extensions with their parts
  and placements, key paths of contract leaves, theme values per condition, a hook attribute, and part names for web
  components; references to sibling manifests, with a `package.json` field that points to the published manifest.
- Diagnostics: a check of the library's own sublayer order, and dependent layers checked together as one group.
