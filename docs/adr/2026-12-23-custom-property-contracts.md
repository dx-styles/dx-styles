# Custom property contracts: leaves, names, references and empty values

Status: Accepted, implemented (2026-12-28). Proposed 2026-12-23.

Amended: 2026-12-23, with the contracts, which are now in the repository: the Evidence names their tests, a `var()`
inside a default must be a reference too, `varName()`, `setVar()` and `assignVars()` read the name of a reference alone,
the rule for a path that starts with `--` covers `case` and `naming`, and WyW's `static` strategy needs a `const`.

Amended: 2026-12-23, with the options of `createTheme()`: it takes the contract in two forms too, and the counts of the
type check are measured again.

Amended: 2026-12-23, with `createGlobalTheme()`: the counts of the type check include its calls.

Amended: 2026-12-24, with the styling manifest: it has the labels, and nothing checks `declaredOn` yet.

Amended: 2026-12-24, with one reader for styles, themes and references: the grammar of a fallback has the address in
`url()`, and an escape of hex digits takes one white space after it, a line break included.

Amended: 2026-12-26, with what a later 2.x may name: the names that the rules give are frozen, their build errors are
not, and `$root` is reserved for a group's own token, which the types read as a group. The counts of the type check are
measured again.

## Context

A library built with dx-styles exposes custom properties of several sorts: design tokens that themes set; component
properties that applications set and the library reads with a default; context properties that a part sets for its
descendants; properties that a script writes at run time; and private properties that only the library's own rules
use. Libraries name these groups in their own words, and their reference documentation lists each property with a
description, a heading and its status. dx-styles 1.7 has token contracts with readable names and `createVar()` with
names hashed by file and call index, and these gaps:

- **No defaults.** A component that must render without a theme class repeats the default as a fallback in every
  reference.
- **Fallbacks break the helpers.** `varName()` throws on `var(--a, …)`; `assignVars()` and `createTheme()` read a leaf
  with `/^var\((--[^)]+)\)$/`, so `var(--a, 4px)` becomes the property name `--a, 4px`, and `assignVars()` drops a
  `var(--a, var(--b))` leaf without an error.
- **Names without rules at the edges.** Keys, explicit names and prefixes (once trimmed) are taken as written, so a key
  with a space or a comma gives a name that is not one CSS identifier, and nothing defines how a reference is read.
- **No stable private names.** In 1.7, `createVar()` names change when another package builds the file from source,
  because their hash takes the file's path from the root of that build. The default salt of hashed names, already in
  the repository ([dx-styles/dx-styles pull request 75](https://github.com/dx-styles/dx-styles/pull/75)), hashes the
  package's name and the file's path inside the package instead, so the name no longer depends on the root of the
  build. It still changes when that build sets another `displayName` or `classNameSlug`, when the file moves, or when
  another dx-styles call is added above it (see the record on parts and states).
- **Three copies of the naming rule**: `style-primitives.ts`, `src/internal.ts`, and WyW's `token-contract-call`
  semantics.
- **Types across versions.** `assignVars()` and `createTheme()` infer a contract's shape through a mapped type. When an
  application and a library use two versions of dx-styles, which TypeScript does not merge, the application cannot
  infer the shape of the library's contract: a nested contract is rejected, and one without groups loses its checks.
- **No empty value.** Space toggles (`--on: ;` against `--on: initial`) need an empty custom property. dx-styles drops
  `""`, stylis before 4.4.0 drops `--x: ;`, and stylis 4.4.0 prints it as `--x:;`.
- **A guessed unit.** A number on a custom property gets `px` in build-time CSS (`createTheme()`, and `css()` for a
  key such as `"--gap"`) but not at run time (`assignVars()`).
- **Nothing for reference docs.** A contract cannot describe a property, list it under a heading, mark it experimental
  or deprecated, or say where the library itself declares it.

The examples use a library named acme: its tokens contract `tokens` has the prefix `acme`; its button reads the
component properties of `buttonVars` (prefix `acme-button`) with defaults; and its toolbar sets the gap between its
items through `toolbarVars` (prefix `acme-toolbar`).

## Decision

### Leaves

```ts
type ContractLeaf =
  | null // name from the path
  | string // explicit name: "--x" as is, "x" becomes "--<prefix>-x", "" means the path (as in 1.x)
  | {
      $name?: string;
      $default?: string | 0; // a value or another leaf; the only number allowed is 0
      $description?: string; // the leaf's text in the manifest
      $category?: string; // replaces the contract's category
      $stability?: "experimental" | "stable"; // replaces the contract's stability
      $deprecated?: true | string; // a message names the replacement
      $declaredOn?: (AnyPart | "themes")[]; // replaces the contract's list
    };
```

An object with at least one key, all of which start with `$`, is a leaf. An object without `$` keys is a group, so
`{}` stays an empty group, as in 1.x. Mixing them, or a group key that starts with `$`, is a build error, and so is an
unknown `$` key. A leaf with `$default` makes every reference carry the default:
`{ bg: { $default: tokens.color.primary } }` gives `var(--acme-button-bg, var(--acme-color-primary))`. A `$default`
that names another leaf inserts that leaf's full reference, its own default included:
`var(--a, var(--b, var(--c, 4px)))`.

`$description` is the leaf's text in the styling manifest, a file that a collector generates from the build's metadata
(see the record on the styling manifest and diagnostics), and reference documentation can be generated from it. TSDoc
on the keys of the shape stays what editors show, and survives declaration emit.

`$category`, `$stability`, `$deprecated` and `$declaredOn` set the contract option of the same name for one leaf. With
`$description` they describe the property: they change no CSS and no name, and they never reach the published
contract, which holds only reference strings.

### Contract options

```ts
createTokenContract(shape, {
  prefix: "acme-button",
  case: "kebab", // "as-is" by default
  naming: "readable", // or "hash"
  internal: false, // by default true with hashed names, false with readable ones
  category: "Button", // the heading of the leaves in reference docs
  stability: "stable", // the leaves' default
  // deprecated: "Use acme-action.", // true, or a message that names the replacement; marks every leaf
  declaredOn: [], // where the library's own rules may declare the leaves
});
```

- `internal` marks a contract as private to the library. Its default follows `naming`, and it can be set either way, so
  a readable private contract is possible. Like an internal block (see the record on parts and states), a private
  contract stays out of the manifest. A property that is documented but unstable is `stability: "experimental"` and not
  internal.
- `category` sets a label for every leaf, and `$category` on a leaf replaces it, as `$stability` does; a leaf can
  replace the label but not clear it. The value is a non-empty string, or the build fails, and the functions throw the
  same error without the build plugin. `category` is the heading under which reference docs list the property;
  dx-styles gives it no meaning, and it is independent of the contract's groups. It stays one string for all of 2.x,
  is not part of a property's identity, and is not in the hash input.
- `stability` has two values, `"experimental"` and `"stable"`, and is the leaves' default. `deprecated` is `true` or a
  message that names the replacement when there is one; it marks every leaf, a leaf's `$deprecated` replaces the
  message, and no leaf clears it. Lifecycle words map onto these: alpha, beta, preview, labs, draft and prototype are
  experimental; ready, active and public are stable; a property that is not documented belongs in an internal
  contract.
- The manifest's variable entry carries the effective values. Its `name`, `default` (the CSS text of `$default`),
  `description` and `deprecated` follow the `cssProperties` items of the Custom Elements Manifest in name, type and
  meaning, so an export to that format maps them one to one; `category` and `stability` have no field there.

### Where the library declares a property

Part handles are defined in the record on parts and states. The manifest has the list, and the check that this section
describes, with the collector's option `strict`, is not built yet. `declaredOn` on the contract, and `$declaredOn` on a
leaf, take a list of part handles and the word `"themes"`, on any contract:

> `declaredOn` lists where the library's dx-styles rules may declare the property: the rules that `css()`, recipes
> and theme calls emit in the build whose metadata the collector reads. A part handle allows rules whose subject is
> that part; a declaration on a pseudo-element of that part counts as on the part. `"themes"` allows `createTheme`
> and `createGlobalTheme`. `[]` allows none. No list means no check, and there is no implicit root. The collector
> has one warning, "declared where its contract does not allow", which `strict` makes an error. The list says
> nothing about values set at run time or about who else sets the property, and `[]` does not mean "set by
> applications". `declaredOn` binds the rules of the contract's own package; a kit built on another kit that sets a
> base property is a consumer.

Typical lists are `["themes"]` for tokens that only themes set, `[]` for component properties that the library reads
with a default and only applications set, and the parent part for a context property:

```ts
const toolbar = defineParts("acme-toolbar", { root: {}, item: {} });

export const toolbarVars = createTokenContract(
  { gap: { $default: "4px", $description: "Space between the items of a toolbar." } },
  { prefix: "acme-toolbar", case: "kebab", category: "Spacing & Sizing", declaredOn: [toolbar.root] },
);
```

The toolbar's root sets `--acme-toolbar-gap` in its compact variant, and the items read it. A declaration of it in a
rule whose subject is an item, or in a theme, is against the list. A part handle names its block, so two blocks that
have a part of the same key never mix, and the manifest writes an item as `"themes"` or
`{ "block": "acme-toolbar", "part": "root" }`. Anything else in the list, a bare part key among them, fails the build.
A leaf's list replaces the contract's.

### Names

These rules are part of the dx-styles 2.x contract; shared test vectors pin their output, and a change of a name that
they give is a major release. A build error of these rules gives no name. So a minor may give a name in its place, if
every 2.x copy reads that name, and every contract that builds today keeps its names.

- **Name characters**: the code points that CSS Syntax Level 3 allows in an identifier without escapes, read by code
  point: ASCII letters and digits, `-`, `_`, and the non-ASCII ranges that its definition of an ident code point
  lists. So `é` and astral letters are name characters, and a no-break space, `×` and U+2028 are not, even where a
  browser still accepts them. A lone surrogate is none: a stylesheet reads it as U+FFFD, while `style.setProperty()`
  keeps it, so the two would name different properties.
- **Prefix**: trimmed, as in 1.x; not empty; made of name characters. `case` never converts it.
- **Path names**: `--<prefix>-<key>-<key>…`. Each key is made of name characters; any other character is a build error
  (hashed names do not contain the keys, so they take any key). With `case: "kebab"`, each key is converted by
  `k.replace(/([a-z0-9])([A-Z])/g, "$1-$2").replace(/([A-Z]+)([A-Z][a-z])/g, "$1-$2").toLowerCase()`: `bgHover` →
  `bg-hover`, `URLColor` → `url-color`, and digits never split (`step10` stays `step10`). As in 1.x, a path that starts
  with `--` gives a name without the prefix: `{ "--brand": { fg: null } }` gives `--brand-fg`. `case` converts its keys
  like any others (`--brandFg` → `--brand-fg` with `"kebab"`), and with `naming: "hash"` its name is hashed like any
  other, prefix included.
- **Explicit names**: a string leaf or `$name`, never converted by `case`. A name that starts with `--` is used as
  written and needs at least one more name character (`--` alone is reserved by CSS); another name is made of name
  characters and becomes `--<prefix>-<name>`. An empty string means the path name.
- **Readable names from keys**: the record on parts turns part keys, state names and variant axes into class and
  attribute names by the same rule, and its types compute those names too. Such keys match `^[a-z][a-zA-Z0-9]*$`
  (state names may also be kebab case) and have no two capitals followed by a lowercase letter: `URLColor`,
  `cellURLColor` and `xURLColor` are rejected. That is the only case where the rule's second step splits a run of
  capitals and the simpler rule of the types does not.
- **Hashed names**: `--<prefix>-<hashString(stableStringify(["contract-leaf", prefix, …path]))>` over the trimmed
  prefix and the original keys, with the hash function that dx-styles already uses for scoped class names. Packages
  that build one contract, from source or from a published copy, get the same names, and so do two copies of one
  library. The names depend on the prefix and the key path only: no module path, binding name or other identity of the
  contract enters the hash. So a hashed contract takes a prefix that names it (`acme-button`, not the library's prefix
  `acme` alone), since two hashed contracts with one prefix and one key path get one custom property.
- **Collisions**: two leaves of one contract that get one name are a build error when the names come from the hash
  or from paths under `case: "kebab"` (`bgHover` and `bg-hover`); a `$name` on one of the leaves resolves it. Explicit
  names are not checked, since a shape may name one property twice on purpose, and a contract with `case: "as-is"`
  and readable names keeps the 1.x behaviour.
- **Collisions across contracts**: two contracts in one file that give one custom-property name, at least one of them
  hashed, are a build error that names both contracts and the name. Contracts with readable names only build as in
  1.x. The manifest collector reports one name that two contracts across all its input files declare in different ways,
  or that a public and a private contract share.

Every name these rules give is one that `parseVarRef()` reads. None may be `--dx-styles-empty`, which is reserved (see
"Empty values and numbers").

### One naming module

One source file holds the contract builder, the name rules and the reading of references, and the processor, the
preeval runtime and the runtime all use it. `createTokenContract` moves from WyW's `token-contract-call` semantics to
`preeval-call`, which `css()` and `createTheme()` already use, so WyW no longer needs its own copy of the rule.
The module, `src/contract-core.ts`, and the move of `createTokenContract` to `preeval-call` came first
([dx-styles/dx-styles pull request 71](https://github.com/dx-styles/dx-styles/pull/71)); `varName()`, `setVar()`,
`assignVars()` and `createTheme()` read references with it too.

In built JavaScript a contract is a plain object literal of reference strings, never wrapped in `Object.freeze()`, so
that an application's build reads it statically from the published package. The `static` strategy of WyW reads it only
from an exported `const`, and Vite 8 writes a top-level `const` as `var` by default, so a library that supports that
strategy builds with `output.topLevelVar: false`; the default strategy, `hybrid`, reads both. dx-styles is built so too,
for `emptyValue`. The type of a contract is read-only.

### References

`parseVarRef(ref)` reads a string that is exactly one `var()` reference and returns its name and fallback, or
`null`. It reads code points, so a lone surrogate matches nothing:

```ebnf
reference = var, "(", [ws], name, [ws], [",", fallback], ")";
var       = ("v" | "V"), ("a" | "A"), ("r" | "R");
name      = "--", name-char, {name-char};
name-char = ? an ASCII letter or digit ? | "-" | "_" | ? a non-ASCII ident code point of CSS Syntax 3 ?;
ws        = ws-char, {ws-char};
ws-char   = " " | ? tab ? | ? line feed ? | ? carriage return ? | ? form feed ?;
fallback  = {top-item};                                  (* may be empty *)
top-item  = string | comment | escape | address | block
          | ? any character except ( ) [ ] { } " ' \ ; ! and a "/" that starts a comment ?;
block     = "(", {item}, ")" | "[", {item}, "]" | "{", {item}, "}";
item      = string | comment | escape | address | block
          | ? any character except ( ) [ ] { } " ' \ and a "/" that starts a comment ?;
string    = '"', {? any character except " \ and a line break ? | escape}, '"'
          | "'", {? any character except ' \ and a line break ? | escape}, "'";
address   = ("u" | "U"), ("r" | "R"), "l(", {? any character except ( ) " ' and \ ? | escape}, ")";
escape    = "\", hex, {hex}, [ws-char | ? carriage return, line feed ?]          (* one to six digits *)
          | "\", ? any character except a hex digit and a line break ?;
hex       = ? an ASCII hex digit ?;
comment   = "/*", ? any characters up to the first "*/" ?, "*/";
```

- The fallback is the text after the first comma, up to the closing parenthesis, trimmed; it is `""` for
  `var(--a,)`. `var(--a, url("a)b.png"))` reads as `--a` with the fallback `url("a)b.png")`; `var(--a b)`,
  `var(--a, b; c)` and ` var(--a)` read as `null`.
- An `address` is read before a `block`, where `url` is a whole name: no letter, digit, `-`, `_`, `@`, `#`, escape or
  character outside ASCII stands before it. So `var(--a, url(/a/*.png))` reads as `--a` with the fallback
  `url(/a/*.png)`, and `var(--a, url(/*)*/))` as `null`. The bracket of any other `url(`, such as `url("a.png")` or
  `URL(a.png)`, starts a `block`.
- The grammar follows CSS in the function name's case, whitespace around the name, an empty fallback, and strings,
  escapes, comments, addresses and nested blocks in the fallback. It rejects a comment or an escape in or around the
  name, a `;` or `!` outside blocks in the fallback, and any text around the reference.
- `parseVarRef()`, `createTheme()`, `$default` and `fallbackVar()` use the whole grammar. A leaf that has a value in a
  theme and that the grammar does not read is a build error.
- `varName()`, `setVar()` and `assignVars()` need the name alone and run on every render of a page, so one expression
  reads it: `var(`, the name with white space around it, then `)`, or a comma and any text up to the last `)`. They do
  not look at that text, which the build that wrote the contract has checked, and a page that only calls them loads no
  parser. So they also give a name for three kinds of strings that the grammar rejects: a reference with a broken
  fallback, such as `var(--a, b; c)`; one with a fallback and more text behind it, a second reference included, so that
  `var(--a, 1px) var(--b, 2px)` gives `--a`; and one whose name holds a non-ASCII character that a contract refuses,
  such as `×`: the exact list of characters would add about 80 bytes to a page, gzipped. They run the same code in a
  build and in a page. Any other string, such as `var(--a b)`, `var(--a) var(--b)` or `--a`, is a build error, and at
  run time an error that they throw.
- Every default must be a fallback that the grammar reads, and must not be empty. `createTokenContract()` checks each
  `$default`, and `fallbackVar()` each string argument, where the contract or the call is built; a failure is a build
  error, or a thrown error without the build plugin, that names the leaf. `"1px !important"`, `"a)b"`, `"x; y"` and
  `""` fail. `emptyValue` is the explicit empty default. Without the check, a library could publish a leaf that fails
  only where an application reads it.
- Every `var()` inside a default, at any depth, must be a reference that the grammar reads as well, so `"var(acme-fg)"`
  and `"calc(var(-b) * 2)"` fail. Browsers drop a declaration that holds such a `var()` even where the outer property is
  set, so the leaf would work nowhere, with no message. As in a leaf, a name with an escape or a comment around it fails
  too, although CSS reads it; accepting it later breaks nobody. The fallback of such a `var()` passes the check of a
  default too, except that it may be empty. So a fallback that ends in an escaped space fails at every depth: Chromium
  reads that space as U+FFFD, and `\20` writes one that it keeps. `parseVarRef()` itself reads the fallback of a
  hand-written reference without this check. A malformed `url()` in a default is not reported, nor is an escaped space
  at the end of an `env()` or an `attr()`.
- `fallbackVar()` puts each further argument into the innermost reference: `fallbackVar(a, b, "4px")` gives
  `var(--a, var(--b, 4px))`, and `fallbackVar(buttonVars.bg, "#0b57d0")` gives
  `var(--acme-button-bg, var(--acme-color-primary, #0b57d0))`, which keeps the leaf's own default. An argument after a
  fallback that is a plain value, or after `emptyValue`, is an error: the chain already ends there.
- `setVar()` and `assignVars()` return ``Record<`--${string}`, string | number>``, with no brand: React's `style`
  prop, object spreads and `css()` accept it, as they accept 1.7's `Record<string, string | number>`, and so does the
  `extra` option of a theme call (see the record on themes) next to an `@media` block, where 1.7's type fails.
- `assignVars()` and `createTheme()` take the contract in two forms. The first is typed from the contract value
  (`assignVars<const C extends object>(contract: C & ContractObject, values: PartialValuesOf<C>)`), so a contract typed
  by another version of dx-styles still type-checks, and a nested one still rejects an unknown key. Its type parameter
  is any object, so that code that gives the shape as the type argument, such as `typeof assignVars<Shape>`, compiles as
  with 1.7. The second is the 1.7 signature, so helpers generic over `TokenContract<T>` keep compiling. A call that the
  first rejects falls through to the second, so across versions a contract without groups still accepts unknown keys, as
  in 1.7. `createTheme()` has the first form twice, for a full and for a partial theme (see the record on themes).
- Every type that contracts, references and themes use is exported from the root entry, so that a library's
  declaration emit can name it. The types are structural: no `unique symbol`.

### Empty values and numbers

- `emptyValue` is an exported constant for the empty value of a custom property, such as a space toggle that is on:
  `setVar(toggle, emptyValue)`. It is the string `var(--dx-styles-empty,)`, a reference to a property that nobody
  declares, with an empty fallback. It is an ordinary value to build tools: stylis 4.3.0, 4.3.2, 4.3.6 and 4.4.0 keep
  the declaration, and a toggle set to it works in Chromium after Lightning CSS, esbuild and cssnano (see Evidence).
  Less 4.9.1 is an exception: it drops the comma, which makes the toggle invalid, so the built CSS must not go through
  it. The comment form `--x: /**/;` is dropped by stylis before
  [4.3.3](https://github.com/thysultan/stylis/commit/014c44613af47fa6035df1618829448ad9c8800a), and dx-styles accepts
  `stylis: ^4.3.0`. An empty fallback gives the empty value, which is valid since Chrome 99, Firefox 91 and Safari 15.4.
  The form is final: the pipeline tests named under Evidence run it through each minifier. As a default it gives
  `var(--x, var(--dx-styles-empty,))`. The name `--dx-styles-empty` is reserved: a contract, `createVar()`, `setVar()`
  or a style that declares it is a build error. `""` keeps its 1.x meaning: no declaration. `emptyValue` on a regular
  property is a build error.
- A number other than `0` on a custom property in build-time CSS is a build error. Its message names the call, the
  leaf path or the key, and the value, says that 1.x wrote `<n>px`, and advises `"<n>px"` for a length or `"<n>"`
  where the property is read as a number (a font weight, a line height, a z-index, a factor in `calc()`). This covers
  themes and every style object: `setVar()` and `assignVars()` return plain objects, so the build cannot tell their
  output from a hand-written `"--gap": 8`. At run time `setVar()` and `assignVars()` keep numbers as they are. The
  theme calls also reject such numbers in their types (see the record on themes).
- `$default` and `fallbackVar()` take strings and `0`. Another number is a type error and an error with the same
  advice: `{ minHeight: { $default: 32 } }` would give `var(--acme-button-min-height, 32)`, which is invalid where a
  length is expected, and nothing would report it.

## Alternatives

- **Tying privacy to hashed names.** A library may keep private properties readable (many use a `--_` prefix) or hash
  them. `internal` marks a contract as private whatever its naming; only its default follows `naming`.
- **A fixed set of kinds for custom properties**, each with its own rules. Libraries use many words for these groups,
  and the same word means different things in different libraries; a closed set would freeze one taxonomy for all of
  2.x. A free `category` and the optional `declaredOn` check cover the same needs.
- **Another word for the label.** `group` is a contract's nested object, `role` reads as the ARIA attribute, `label`
  is a common part key, and `kind` is a closed discriminant elsewhere in dx-styles.
- **Stability values that a library defines.** Two values, a separate `deprecated` and a free `category` stay readable
  by any tool, as in the Custom Elements Manifest and TSDoc.
- **Always allowing a block's root in `declaredOn`.** A library that sets a property at a root lists that root; an
  implicit entry would allow declarations the library never meant, and the list would no longer say where the library
  declares.
- **A word for run-time writers inside `declaredOn`**, such as `"script"`. It would change the type of a list that
  typed manifest readers already switch on; facts about run time, if they come, get a field of their own.
- **Escaped characters in names** (`--a\.b`). Every such name would have two forms, the escaped CSS text and the name
  that `style.setProperty()` takes. A copy of 2.0 does not read a reference to such a name, so only a major release
  could add them.
- **`{group.token}` references inside `$default`**, as design-token files write them. A `$default` already names
  another leaf through its reference; a generator resolves the paths when it writes the contract.
- **A stronger hash for hashed names.** A second hash function to maintain; with one function, a collision is a
  build error with a one-line fix.
- **The module path or the binding name in the hash input**, so that two hashed contracts with one prefix get
  different names. A contract built from source and from a published copy, and two copies of one library, would then
  get different names; a prefix that names the contract keeps them equal.
- **Types that accept `$` keys on groups already**, so that a later key there would not force an upgrade. The 2.0 types
  would then stop rejecting a misspelled `$` key on a leaf whose value is no leaf itself, such as `{ $defualt: 0 }`.
  They do not reject one with a string or `null`, which reads as a group with a leaf of that name; the build error names
  every misspelled key.
- **A brand on the result of `assignVars()` and `setVar()`**, to tell it from a hand-written object. React's style
  type has only optional properties, and TypeScript rejects a value that has no property in common with such a type,
  so `style={assignVars(…)}`, the documented use, would stop compiling. A library that forbids hand-written keys can
  do so with a lint rule.
- **Keeping 1.7's `Record<string, string | number>` as the result type.** No new type errors, but its index signature
  covers every key, so in theme `extra` an `@media` block next to the custom properties is rejected.
- **Typing `assignVars()` and `createTheme()` only from the contract value.** Accepts contracts across versions, but
  breaks helpers written against `TokenContract<T>` in 1.7.
- **A regular expression for whole references.** It cannot balance parentheses, which every fallback with a nested
  reference needs, and it leaves whitespace, strings and comments undefined. It is enough where only the name is read.
- **The whole grammar in `varName()`, `setVar()` and `assignVars()` too.** They would repeat a check of the contract's
  build on every render and drop what they read, for about 0.7 kB more in a page, gzipped, and several times the time
  for a leaf with a default.
- **`""` as the empty value.** Silently changes code such as `"--x": cond ? "red" : ""`, which today declares
  nothing.
- **A comment, ` /**/`, as the empty value.** Browsers read it as the empty value, but stylis before 4.3.3 drops the
  declaration, and dx-styles accepts `stylis: ^4.3.0`, so a toggle would fail with no message in a project whose lock
  file holds an older version. Requiring stylis 4.3.3 would move the problem to every project that pins an older one.
- **Dropping `px` from numbers silently, or writing numbers in defaults as given.** `padding: var(--size)` would
  become invalid without a word; an error can be relaxed later, a silent change cannot be taken back. Only the library
  knows the unit: libraries whose JavaScript themes hold numbers pick it by their own key rules.

## Evidence

The Test column names the test that repeats a row. The browser tests run in Chromium, Firefox and WebKit in CI; a
result that has run in one engine only says so: "checked in Chromium only".

| Case | Result | Test |
| --- | --- | --- |
| `--x: ;` through stylis 4.3.0 and 4.3.6 | dropped | `test/cascade-stylis-versions.test.ts` |
| `--x: ;` through stylis 4.4.0 | `--x:;` | `test/cascade-stylis-versions.test.ts` |
| `--x: /**/;` through stylis 4.3.0 | dropped | `test/cascade-stylis-versions.test.ts` |
| `--x: /**/;` through stylis 4.3.6 and 4.4.0 | `--x: ;` | `test/cascade-stylis-versions.test.ts` |
| `--x: var(--dx-styles-empty,);` through stylis 4.3.0, 4.3.6 and 4.4.0 | kept | `test/cascade-stylis-versions.test.ts` |
| `emptyValue` as a declaration and as a default, built by WyW with stylis 4.3.0, 4.3.2, 4.3.6 and 4.4.0, and with `preprocessor: "none"` | kept | `test/custom-properties.test.ts` |
| `--x: ;`, `--x: /**/;` and `--x: var(--dx-styles-empty,);` through Lightning CSS 1.32.0, minified | the declaration is kept in every form | `test/cascade-stylis-versions.test.ts` |
| `emptyValue` as a declaration and as a default after Lightning CSS 1.32.0 through Vite's `build.cssMinify`, at Vite's default CSS target and at one that keeps nesting, in library and application builds | the text is kept, and the toggle and the default work; checked in Chromium only | `test/pipeline/empty-value.test.ts` |
| The same after Lightning CSS 1.33.0 as a separate step | the same | `test/pipeline/empty-value.test.ts` |
| The same after esbuild 0.28.1 through Vite's `cssMinify: "esbuild"` | the same | `test/pipeline/empty-value.test.ts` |
| The same after cssnano 10.1.0 as a separate step | the same | `test/pipeline/empty-value.test.ts` |
| A space toggle with `--t: ;`, `--t:;`, `--t:` and `--t:/**/;` | the empty value in every form | `test/browser/empty-values.test.ts`, in Chromium 160, Firefox 162 and WebKit 27.2 |
| ` /**/` set in an inline style or with `style.setProperty()` | the empty value | `test/browser/empty-values.test.ts`, in Chromium 160, Firefox 162 and WebKit 27.2 |
| A space toggle set to `var(--dx-styles-empty,)`: declared, inherited, as a fallback, inside `@media`, in an inline style and with `style.setProperty()` | the empty value; checked in Chromium only | `test/browser/empty-values.test.ts` |
| 100 modules reading a generated 1,000-leaf contract, transform time with `preeval-call` against `token-contract-call` | five alternating runs on Node 24.22.0, on one machine: a median of 166 ms with each, and byte-identical CSS for all 100 modules | the measurement of [dx-styles/dx-styles pull request 71](https://github.com/dx-styles/dx-styles/pull/71) |
| The same 100 modules reading the contract, the contract with a default on every third leaf, and a plain object of the same references | five alternating runs on Node 24.4.1, on one machine: medians of 170, 172 and 166 ms; the CSS from the plain object is byte-identical to that from the contract | measured once, with no test |
| Type-check cost of a flat contract of 2,600 leaves, a nested one of 2,688, a package of 85 contracts and that package with defaults that refer to a global contract, through `createTokenContract()`, `assignVars()`, `createTheme()` and `createGlobalTheme()`, on TypeScript 5.8.3, 6.0.3, 7.0.2 and 7.1.2 | every case grows at most 2.5 times when its size doubles, and stays below its instantiation ceiling; on 6.0.3: 0.96, 1.47, 0.26 and 0.32 million instantiations against ceilings of 1.50, 2.20, 0.48 and 0.54 million | `test/type-performance/contract-cases.test.ts` |
| `style={assignVars(…)}` when the result type carries a brand property, on TypeScript 5.8.3, 6.0.3, 7.0.2 and 7.1.2 with @types/react 19.2 | a type error for an optional and for a required property; ``Record<`--${string}`, string \| number>`` compiles, also in spreads | `test/contract-types.test.ts` |
| A nested contract typed by another version of dx-styles, passed to a function typed from the shape alone, and to `assignVars()` | rejected by the first; accepted by `assignVars()`, which still rejects an unknown key | `test/contract-types.test.ts`, and `test/cross-major.test.ts` for a library built with 1.7.1 |
| A published contract, as a plain object literal and wrapped in `Object.freeze()`, read by an application under `eval.strategy: "static"` with WyW 2.7.2 | the literal is read from an exported `const`; a frozen object fails, and so does a `var` | `test/consumer-harness.test.ts` |
| `emptyValue` as a declaration and as a default under `eval.strategy: "static"` with WyW 2.7.2 | read from the published dx-styles | `test/consumer-harness.test.ts` |
| A leaf with the default `var(acme-fg)` whose own property is set, in a `color` declaration | the declaration is dropped; with the default `var(--acme-fg)` it takes the property's value; checked in Chromium only | measured once, with no test; the error that prevents it: `test/naming-vectors.test.ts` |
| What the reading of references costs a page that calls the functions at run time, against 1.7.1: minified and gzipped with Vite 8.1.7, and timed on Node 24.4.1 | `assignVars()` 1.1 → 1.8 kB, `setVar()` 0.9 → 1.3 kB, `varName()` 0.9 → 1.2 kB, and `createTokenContract()`, which a build replaces, 1.2 → 4.6 kB; `cx()` is unchanged. Both sides of each size hold 0.6 to 0.7 kB of the runtime of `css()`, which such a page no longer loads. `varName()` of `var(--name)` 26 → 31 ns and of a leaf with a default 44 ns, which 1.7.1 does not read; `setVar()` 0.13 → 0.15 µs; `assignVars()` of three leaves 0.3 → 0.5 µs and of 1,000 leaves 0.19 → 0.27 ms, with defaults 0.28 ms | measured once, on one machine; that a page with only the first three functions loads no parser: `test/published-package.test.ts` |

Prior art:

- Libraries sort their custom properties under their own words: tokens, component tokens, styling hooks, theme
  parameters, categories, groups and tiers. Documentation tools list entries under a category (Storybook's arg table,
  TypeDoc's `@category`).
- Headless primitives write some documented properties at run time. Radix declares its per-component
  `--radix-select-*` names inline on the content, over its internal `--radix-popper-*` names, and a library's own
  `assignVars()` in a `style` prop does the same. So `declaredOn: []` says nothing about run time.
- Unitless custom properties are common: React Spectrum 2 sets its scale and its base font size as bare numbers that
  `calc()` reads, which a `px` guess breaks. Libraries whose JavaScript themes hold numbers add `px` to lengths and
  leave weights and scales bare by their own key rules (MUI, Ant Design, AG Grid).
- Token surfaces of public libraries reach thousands of leaves: Prime's component tokens, Spectrum CSS's tokens, and
  the variables that the design tools of Arco, Semi and TDesign emit.

## Consequences

- Breaking: `assignVars()`, `setVar()` and `varName()` fail the build, or throw at run time, for a leaf in which they
  find no name, such as `var(--a b)`, where 1.x took `--a b` for the name and `assignVars()` skipped a leaf that it
  could not read; `createTheme()` fails the build for every leaf that is not one reference, such as `var(--a b)` or
  `var(--a, b !important)`, where 1.x wrote a broken declaration; an object of `$` keys is a leaf, and a group key that
  starts with `$` fails the build; a number other than `0` on a custom property in build-time CSS fails the build; a
  key, explicit name or prefix with a code point outside CSS Syntax 3's ident code points fails the build, where 1.x
  wrote a name that browsers drop, read as another name, or accept only outside the specification; and a declaration of
  `--dx-styles-empty`, the name that `emptyValue` reserves, fails the build. Each message names the fix.
- Narrower types: code that compiles and runs on 1.7 fails to type-check, and each case has a one-line fix. In the
  result of `assignVars()` or `setVar()`, reading or writing a key that does not start with `--`, and indexing with a
  plain `string`, are type errors (index with the `--` name, spread the result into a new object, or type the variable
  `Record<string, string | number>`), while writing a `--` key still compiles. Writing into a contract is a type error
  (build another contract, or set values with `assignVars()` and themes).
- Applications that pass a contract with defaults, of a library built with 2.0, to `assignVars()`, `createTheme()`,
  `setVar()` or `varName()` need dx-styles 2, or a 1.7 patch release that reads references with fallbacks and has the
  same two overloads; the documentation names the minimum version. That patch release is planned and not yet released;
  its version number goes here when it ships.
- The names that the naming rules give, the hash, the reference grammar and the way a default is written are frozen for
  2.x; one file of test vectors is shared by the 1.7 patch release and 2.0. What the rules reject is not frozen: see
  "Names".
- `category`, `stability`, `deprecated`, `$description` and `declaredOn` never change CSS, names or the published
  contract. Unknown `$` keys are build errors, so a later 2.x can add leaf keys without changing what a contract that
  builds today means. A leaf object with a new `$` key stays a leaf for the types of every 2.x copy of dx-styles.
- A later key on a group or on the contract as a whole (a category for a group, run-time facts or aliases
  for the whole contract), and a later kind of `$default` value (a function, say), force an upgrade
  on applications and libraries that type-check against a library that uses them, and are accepted as such. A
  library's declarations print the contract's whole shape, and an older copy's types read a group's `$` key as a
  required leaf, and a `$default` that is not a string or `0` as no contract at all in a flat contract and as a
  required leaf in a nested one. Type tests pin both with a hand-written declaration file.
- The key `$root` is reserved for a group's own token, by the name that design-token files give it, and forces no
  such upgrade. It fails the build of 2.0 as any other `$` key on a group does, but the types of 2.0 read an object with this
  key as a group, also where it is the only key. Otherwise they would read such a group as one leaf, and
  `css({ color: tokens.brand })` would compile against a library of a later 2.x and write no color.
- WyW can deprecate `token-contract-call`; that is WyW's decision.

## Verification

The shared vectors of names, references and defaults through the processor, preeval and runtime paths, with the
reference cases also through the 1.7 patch release: name characters by code point, a three-level `$default` chain, the
defaults that fail, `fallbackVar()` into the innermost reference, two contracts with one prefix and one key path that
give one hashed name; the build error for two contracts in one file that give one name, and the collector's report of
one name that two contracts declare in two ways; every leaf form through every helper, at build time and at run time;
numbers in `$default` and `fallbackVar()`; `category`, `stability`, `deprecated`, `internal` and `declaredOn`, with
their errors, with and without the build plugin; `emptyValue` through stylis 4.3–4.4, `preprocessor: "none"`, Lightning
CSS, esbuild and cssnano, in library and application builds, and in Chromium, Firefox and WebKit, also set at run time;
the errors for a declaration of `--dx-styles-empty`; type tests of the result of `assignVars()` and `setVar()` (in
React's `style` prop, spreads and theme `extra`, and the keys it rejects), of contracts typed by another version of
dx-styles, of helpers generic over `TokenContract<T>`, and of a hand-written future declaration file with a `$` key on a
group and a function `$default`, which fails on the 2.0 types; a type-performance check of contracts at the scale of
large libraries; a fixture library's declarations, with a leaf's TSDoc, used by an application; the descriptive fields
and `declaredOn` in the manifest; a published contract read by an application under `eval.strategy: "static"`, and a
frozen copy of it that fails there; an application on the 1.7 patch release setting the properties of a contract built
by 2.0, in its build, at run time and in its types; the build time of a 1,000-leaf contract; the errors.

## Follow-up

- Documentation: a guide to custom-property contracts that teaches the patterns in plain words, each with its
  `declaredOn` list and where applications set the property: theme tokens, component properties read with a default,
  properties declared on the part that reads them, context properties set by a parent part or by palette and context
  classes, private properties, properties that a script writes at run time, and inputs that a script reads. It also
  covers `category`, units for numbers (`"0px"` inside `calc()`), the space-toggle recipe with `emptyValue`, prefixes
  fixed at a library's build and shared by its copies on one page, a prefix that names each hashed contract,
  contracts across versions of dx-styles, the minimum dx-styles version for applications that use a library built
  with 2.0, and a mapping from design-token files in the Design Tokens Format Module to contracts, with a generator
  recipe.
- With a reader of design-token files, in a later 2.x: a readable name for a key that holds other characters
  (`"extra small"`), and `$root` as the value of its group. Until then both are build errors. A leaf under a key with
  other characters takes a `$name`, and the value of a group takes another key and a `$name`:
  `{ accent: { base: { $name: "accent" }, hover: null } }`.
- A WyW issue proposing to deprecate `token-contract-call`
  ([wyw-in-js/wyw-in-js issue 558](https://github.com/wyw-in-js/wyw-in-js/issues/558)).
