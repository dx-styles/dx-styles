# Public styling surface for libraries built with dx-styles

Status: Proposed (2026-12-07).

## Context

dx-styles builds the styles of component libraries. The users of such a library style it with
dx-styles, plain CSS, CSS Modules, Tailwind CSS or another CSS-in-JS tool. Whatever the tool, they
need four things from the library:

- stable names for the parts of a component;
- selectors for its states and variants;
- custom properties they may set;
- a cascade position that lets their own rules win.

dx-styles 1.7.0 has the building blocks for these, but no public surface built from them:

- **Class names are hashes.** `recipe()` and `slotRecipe()` emit `<hash>__base`, `<hash>__<slot>`
  and variant classes. A slot without base styles gets no base class (`baseClassNames` in
  `processors/shared.ts` maps it to an empty string), so it has no class unless a selected variant
  or compound variant styles it. A library that wants a readable class composes
  `createStyleHandle("x")` into a style. That emits a class without CSS, and nothing documents it
  for this use.
- **Handles are typed as string records.** `SlotRecipeStyleHandles.slots` is
  `Partial<Record<string, StyleHandle>>` (`src/internal.ts`), so a misspelled slot name compiles.
- **There is no state selector.** A state is a string key such as `"&[data-disabled]"`, written
  again in every style that uses it.
- **The `layer` option is one layer for the whole build.** `createCssArtifact` in
  `processors/shared.ts` wraps every rule in it, themes and component rules alike. dx-styles emits
  no order statement. The position of the layer among the application's layers comes from the first
  stylesheet that names it, and the bundler decides which one that is.
- **A token contract leaf has no default.** A component that must render without a theme class
  repeats the default as a fallback in each reference. The contract helpers cannot read a leaf with
  a fallback:
  - `varName()` throws on `var(--a, …)` (`VAR_REFERENCE` in `src/internal.ts`);
  - `assignVars()` and `createTheme()` read a leaf with `/^var\((--[^)]+)\)$/` (`src/internal.ts`,
    `style-primitives.ts`). With a literal fallback, `var(--a, 4px)`, they take `--a, 4px` as the
    property name, and `createTheme()` emits a declaration that browsers drop. With a `var()`
    fallback, `var(--a, var(--b))`, `assignVars()` drops the leaf without an error, even when a
    value for it is given, and `createTheme()` fails.
- **A theme is a class with a hashed name.** `createTheme()` takes no selector and no name.
  Defaults for `:root`, or a readable theme class, need a `:global()` rule inside `css()`. That is
  not documented for this use, and the rule lands in the same layer as the component rules.
- **Private variables shared by packages have no stable name.** `createVar()` hashes the file and
  the call index. When two packages share one variable, for example a size mode in one package and
  the component that reads it in another, the name changes if one of them builds the other from
  source.
- **The naming rule lives in three places.** The rule that turns a contract path into a custom
  property name is written in `style-primitives.ts`, in `src/internal.ts`, and in the
  `token-contract-call` semantics of WyW (`packages/transform/src/processors/declarativeSemantics.ts`
  in wyw-in-js). A new leaf form must change all three in step.
- **There is no manifest.** Nothing describes the public surface of a library in a
  machine-readable form, so documentation and contract tests are written by hand.

The examples below use the names of the first library that adopts this design: `dxp` for its layer,
parts and public variables, and `--dxds-*` for its design tokens. That library makes its
product-side decisions separately: names, token values, the state vocabulary and which variables are
public.

## Decision

dx-styles 1.8 adds the eight pieces below. All of them are additions: a project that uses none of
them builds the same CSS as with 1.7. The one new requirement for every project is WyW 2.9
(section 8).

### 1. Cascade

```ts
interface CascadeOptions {
  /** The library's top-level layer, such as "dxp". */
  readonly layer: string;
  /**
   * Sublayers in ascending priority. Default: ["defaults", "theme", "components"].
   * The list must contain "theme" and "components".
   */
  readonly sublayers?: readonly string[];
  /** Layers that the order statement puts around `layer`. */
  readonly placement?: {
    readonly after?: readonly string[];
    readonly before?: readonly string[];
  };
}
```

- **Sublayer by call kind.** Each call goes to the sublayer of its kind:
  - `createGlobalTheme()` → the first sublayer, unless its `sublayer` option names another
    declared sublayer;
  - `createTheme()` → `theme`, unless its `sublayer` option names another declared sublayer;
  - `css()`, `recipe()` and `slotRecipe()` → `components`.

  `keyframes()` stays outside layers, as it does today.

- **The same order statements open every CSS module that dx-styles emits.** With `layer: "dxp"`,
  `sublayers: ["defaults", "theme", "accent", "components"]` and the placement below, they read:

  ```css
  @layer theme, base, dxp, components, utilities;
  @layer dxp.defaults, dxp.theme, dxp.accent, dxp.components;
  ```

  The first statement comes from `placement`, and a build without `placement` emits only the
  second one. The order of layers is fixed by the first appearance of each name, so it no longer
  depends on which module loads first. A bundler that concatenates modules keeps each statement in
  front of the rules of its module.

- **`placement` covers library CSS that loads before the application's CSS.** With
  `after: ["theme", "base"]` and `before: ["components", "utilities"]`:
  - library CSS first: Tailwind CSS v4 preflight (layer `base`) ranks below the library and the
    utilities rank above it, with no action from the application;
  - Tailwind CSS first: the library layer is new when its statement arrives, so it goes last, and
    the statement cannot move it. The application has to declare the order before its imports. The
    diagnostics (section 7) report this case.

  Tailwind CSS first is the common case, because applications usually import their Tailwind CSS in
  the entry file. Placement is a fallback; an application that uses layers declares its full order
  before any import. Two more limits apply when library CSS comes first:
  - an application layer that the statement does not name, such as `reset`, or the layer of a
    second library, is appended after `utilities` when it is declared, and so wins over the library;
  - Tailwind's `theme` layer ranks below the library, so a variable that the application sets in it
    loses to the library's defaults when the names are shared.

- **Layer names are a contract.** The sublayer list and the placement are part of a library's public
  contract, and changing them is a major change for that library. New layers are added nested, such
  as `dxp.components.x`.
- **Compatibility with 1.7.** The `layer` string option keeps its 1.7 output until 2.0: one layer
  for every rule, no sublayers and no order statement. It is deprecated in favor of `cascade`.
  Setting both `layer` and `cascade` is an error, and so is `cascade` together with
  `output: "atomic"`, as `layer` is today.

### 2. Global, named and partial themes

```ts
function createGlobalTheme<T extends ContractShape>(
  selector: string,
  contract: TokenContract<T>,
  values: ContractValues<T>,
  options?: { readonly sublayer?: string },
): void;

function createTheme<T extends ContractShape>(
  contract: TokenContract<T>,
  values: ContractValues<T>,
  options?: { readonly name?: string; readonly sublayer?: string },
): string;

function createTheme<T extends ContractShape>(
  contract: TokenContract<T>,
  values: PartialContractValues<T>,
  options: { readonly partial: true; readonly name?: string; readonly sublayer?: string },
): string;
```

- `createGlobalTheme(":root, :host", contract, values)` declares the default values in the first
  sublayer and returns nothing. The `:host` part covers a library stylesheet that is placed inside a
  shadow root.
- `name` gives a theme class a readable name without a hash, such as `"dxp-theme-dark"`. The build
  rejects two themes with one name in one file. Across files, `collectStylingManifest()` (section 6)
  rejects them, because WyW transforms each file on its own and may cache or parallelize the work.
- A subtree of a contract is a contract:
  `createTheme(tokens.primary, steps, { sublayer: "accent" })` declares only the leaves of that
  subtree.
- A partial theme changes only the variables it declares. A variable declared elsewhere that
  references them keeps the value computed where it is declared. For example, a semantic color
  declared on `:root` as `var(--primary-100)` keeps the root value under an accent class that
  declares only the palette steps. An accent theme therefore also declares the variables that depend
  on its leaves.

### 3. Contract leaves with defaults, readable or hashed names

```ts
type TokenLeaf = null | string | { readonly $name?: string; readonly $default?: string | number };

createTokenContract(shape, {
  prefix: string,
  case?: "as-is" | "kebab", // default "as-is"
  naming?: "readable" | "hash", // default "readable"
});
```

- **`$default`.** A leaf with `$default` makes every reference carry the default. Example:
  `{ rowHoverBg: { $default: tokens.color.bgHovered } }` with `prefix: "dxp-grid"` and
  `case: "kebab"` gives `var(--dxp-grid-row-hover-bg, var(--dxds-color-bg-hovered))`.
  - The library reads such a variable and never declares it, so a value that the application sets
    on any ancestor reaches the use site.
  - A declaration on the component root would hide that value (see Evidence).
  - In `ContractValues` a leaf with `$default` is optional.
- **`$name`** sets the full name of one leaf.
- **`case: "kebab"`** turns camelCase keys into kebab-case segments.
- **`naming: "hash"`** names each leaf `--<prefix>-<hash>`, where the hash covers only the prefix
  and the leaf path, not the file.
  - Two packages that import one contract, or build it from source, get the same names.
  - Hashed names are opaque, which discourages users from depending on them, and the manifest marks
    them private.
  - A hash collision inside one contract fails the build.
  - The hash function and its exact input are part of the dx-styles contract: packages built with
    different 1.x versions must produce the same names, so changing them is a major change.
- **One naming module.** `token-contract-core` holds the naming rule, the flattening of values and
  `parseVarRef(ref): { name, fallback? } | null`.
  - `varName()`, `setVar()`, `assignVars()` and `createTheme()` accept references with a fallback.
  - `assignVars()` reports a leaf it cannot read instead of dropping or misreading it.
  - `fallbackVar(...refs)` builds a chain of private variables.
- **Processor semantics.** The `createTokenContract` processor moves to the `preeval-call`
  semantics, so dx-styles stops using WyW's copy of the naming rule (section 8). This change ships
  in the same release as the new leaf forms: the old copy ignores `case` and `naming`, and reads a
  `{ $default }` or `{ $name }` leaf as a group, so it emits a nested `$default` member, such as
  `var(--dxp-grid-var(--dxds-color-bg-hovered))`, instead of one reference.

### 4. Parts and states

```ts
function createPartsFactory<const TState extends string>(options: {
  readonly states: readonly TState[];
  readonly attributePrefix?: string; // default "data-"
}): DefineParts<TState>;

const defineParts = createPartsFactory({
  states: ["selected", "current", "editing", "invalid", "focus-visible", "disabled"],
});

const buttonParts = defineParts("dxp-button", {
  root: { states: ["disabled", "focus-visible"] },
  icon: {},
});

const gridParts = defineParts("dxp-grid", {
  root: { states: ["focus-visible"] },
  row: { states: ["selected", "current"] },
  cell: { states: ["current", "editing", "invalid"] },
});

gridParts.row.className; // "dxp-grid__row"; the root part is "dxp-grid"
gridParts.row.selector; // ".dxp-grid__row"
gridParts.row.is.selected; // "&[data-selected]"
gridParts.row.not.selected; // "&:not([data-selected])"
gridParts.row.when.selected; // ".dxp-grid__row[data-selected]"
gridParts.row.is.editing; // TypeScript error: not a state of `row`

const grid = slotRecipe({ parts: gridParts, base: { row: {}, cell: {} } });
const button = slotRecipe({ parts: buttonParts, base: { root: {} } });

const badgeParts = defineParts("dxp-badge", { root: {} });
const badge = recipe({ part: badgeParts.root, base: {} });
```

- **Readable classes.** A recipe or slot recipe declared with parts puts the readable class first in
  the class list of each part, including parts without base styles. Part keys are camelCase; the
  class uses their kebab-case form: the key `groupRow` gives `dxp-grid__group-row`.
  - `minifyClassNames` never shortens readable classes.
  - The atomic output keeps them as plain class tokens.
- **States come from the library.** The library supplies the state vocabulary; dx-styles only
  builds the selectors.
  - A state that the part does not declare is a TypeScript error.
  - A key that selects the attribute of a vocabulary state that the part does not declare, such as
    `[data-editing]` on `row`, is a build warning (`undeclared-part-state`).
  - A state is present or absent. `[data-selected]` also matches `data-selected="false"`, which is
    what React renders for `false`, so a component leaves the attribute out instead.
- **One declaration per block.** A block is declared by one `defineParts()` call and styled by one
  recipe. `recipe()` takes the root part of a block without other parts; a block with several parts
  is styled by `slotRecipe()`. Other styles may use its selectors, such as
  `gridParts.row.when.selected`.
- **Build checks.** `defineParts()` is a plain function that runs at build time; the build sees a
  block through the recipe that styles it. Within one file, the build rejects:
  - a block name, or the kebab-case form of a part key, outside `[a-z][a-z0-9-]*`;
  - two recipes for one block;
  - `slots` and `parts` in one call.

  Across files, `collectStylingManifest()` rejects a block that recipes in two files style.

- **Typed handles.** The handles of a recipe declared with parts are typed by its parts and
  variants. For recipes without parts this comes in 2.0.

### 5. Variant attributes

`variantAttributes(recipe, selection)` returns the data attributes of the selected variants:
`{ "data-variant": "primary", "data-size": "small" }`.

- Defaults apply.
- Axis names are in kebab case, after the attribute prefix of the recipe's parts factory (`data-` by
  default).
- `true` gives an empty value; `false` leaves the attribute out.

A component spreads them on its root. Users of other tools then select variants as
`[data-variant="primary"]`, and the attributes come from the same declaration as the styles. An
axis whose attribute matches a declared state of the root fails the build.

### 6. Styling manifest

Each processor adds a `dx-styles:manifest` artifact next to `dx-styles:explain`; WyW writes both
when its `outputMetadata` option is on. The artifact records:

- for each recipe with parts: its block, the parts with their classes and states, and the variants
  with their values, defaults and attributes;
- for each contract: its prefix, naming mode, and the leaves with their names and defaults;
- for each theme: its selector, layer and variables. The selector of a theme without `name` is a
  hash that depends on the file path, so a library names its public themes.

`collectStylingManifest(paths)` from `dx-styles/manifest` merges the artifacts and sorts every list
by name, so the result does not depend on the order of files. It also runs the checks across files
(sections 2 and 4). `processors/styling-manifest-schema.ts` defines version 1. Libraries generate
reference documentation and snapshot tests of their public surface from it. Renaming a part or a
variable then shows up in the snapshot diff.

### 7. Diagnostics

`checkCascade({ layer, placement, root })` from `dx-styles/diagnostics` is meant for development
builds. It reads the stylesheets of `root` (default `document`): `styleSheets`,
`adoptedStyleSheets` and the stylesheets that `@import … layer()` brings in. It never writes to
them. A library inside a shadow root passes that root, because layers there are scoped to the tree.
It reports:

- the library layer placed before an `after` layer or after a `before` layer, with the statement
  the application should add;
- unlayered rules for `*`, `button`, `input`, `select`, `textarea` or `a` that set `margin`,
  `padding`, `border`, `font`, `background` or `color`, with the advice to put them in a layer.

It skips stylesheets that it cannot read, such as cross-origin ones, and lists them.

### 8. WyW

- WyW 2.9 is to add a `raw` CSS rule kind for prelude statements (see Follow-up). A raw rule is
  emitted first in its file, never wrapped, and deduplicated by text. dx-styles 1.8 emits the order
  statements through it and requires WyW 2.9, instead of relying on how WyW merges `atom` rules.
- WyW deprecates the `token-contract-call` semantics and removes them in its next major version.

### What stays out of dx-styles

- The state vocabulary, and which attributes a component sets and when.
- Token names and values, themes and accents.
- Which variables of a library are public.
- Tool-specific recipes for the users of a library, such as Tailwind CSS setup or CSS resets.
  dx-styles documents only the generic cascade rules.
- Documentation generation and snapshot tests over the manifest.

## Alternatives

- **Unlayered rules with zero specificity through `:where()`.** Every unlayered application rule,
  element resets included, would win over the library, and the library's state rules could win over
  its base rules only by source order. Tailwind CSS v4 puts utilities in a layer, so they would lose
  to the unlayered library and need `important` mode.
- **Two builds, layered and unlayered.** This doubles the test matrix, and the unlayered build keeps
  the problems that layers solve.
- **Hand-written fallback literals instead of a global default theme.** Every reference repeats the
  default value and the copies drift apart. `$default` writes the fallback from one declaration,
  and only for variables that the library never declares.
- **Readable names for private variables.** Users find them in the developer tools and depend on
  them. Hashed names are visible there too, but they do not read as an API.
- **Emitting the order statement through `atom` rules.** This depends on how WyW merges rule
  records, and WyW does not promise that order.

## Evidence

The cascade claims were checked with a test page in Chromium 159, Firefox 159 and the Playwright
build of WebKit (version 27.2). Each of the 22 cases gave the expected result in all three engines.
The table lists, in 10 rows, the 13 cases that back this record (the first two rows and the
shadow-root row hold two cases each); the other 9 test the theme and accent combinations of the
first library that adopts it.

| Case                                                                  | Result                                                                                       |
| --------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| Statement with placement, library CSS before Tailwind-like CSS        | Preflight `padding: 0` in `base` loses to the library; a utility in `utilities` wins over it |
| Same, Tailwind-like CSS first                                         | Preflight still loses; the utility also loses, because the library layer is appended last    |
| Application statement first, then Tailwind-like CSS, then library CSS | The utility wins                                                                             |
| No placement, library CSS first                                       | Preflight sets the library component's padding to 0                                          |
| Unlayered application reset                                           | Wins over the library                                                                        |
| Reset in a layer declared before the library                          | Loses to the library                                                                         |
| Variable with a default, set by the application on an ancestor        | Reaches the use site                                                                         |
| Same, with the library declaring it on the component root             | The root declaration hides the application value                                             |
| `:root, :host` defaults in a stylesheet inside a shadow root          | Apply; `:root` alone does not                                                                |
| Unlayered `.u .c` against a layered selector of specificity (0,19,0)  | The unlayered rule wins                                                                      |

## Consequences

- **1.8.** Everything in the Decision section ships in 1.8, together with the `assignVars()` fix.
  Builds that do not use the new options produce the same CSS as before, the `layer` option
  included.
- **WyW 2.9.** dx-styles 1.8 requires WyW 2.9, and the bundler integrations that pin an exact
  transform version move with it. Earlier minor releases raised the WyW version the same way.
- **2.0.**
  - Handles are typed for every recipe.
  - A contract leaf has the type `CssVar`.
  - The `layer` string option is removed.
  - `createStyleHandle()` is no longer a way to add a readable class: parts replace that use, and
    its documentation limits it to classes that dx-styles generated, in this build or in a published
    library. `css()` does not check this: a handle carries only a class name, and a class that
    another package's build generated looks the same as a hand-written one.
- **Library CSS.** Every CSS module of a library built with `cascade` starts with its order
  statements.
- **Readable classes are a contract.** A library's readable classes and public variables become
  part of its semver contract: renaming a part is a breaking change, and the manifest snapshot
  shows it.
- **`!important` inside layers.** The priority of `!important` inverts in layers: an `!important`
  declaration in the library layer wins over an unlayered `!important` one. Libraries should not
  use `!important`.
- **Browser support** stays as documented for `layer` in [WyW integration](../wyw-integration.md),
  including the CSS nesting requirement with `preprocessor: "none"`.

## Verification

Tests for sections 1–6 go into `src/__tests__/run.ts` and `test/*.type-test.ts`; the `raw` rule
kind of section 8 is tested in wyw-in-js. Section 7 and one cascade check need a real browser, which
the repository does not run yet: the existing tests use happy-dom. They add a Playwright runner:

1. **Cascade.**
   - The `layer` option keeps its 1.7 output.
   - The order statements (one without `placement`), first in every module, for any import order.
   - The sublayer of each call kind.
   - `keyframes()` stays outside layers.
   - A nested `@layer` inside a style becomes `dxp.components.x`.
   - Placement, the error cases, `preprocessor: "none"`, and minified output.
2. **Themes.**
   - `:root, :host` in the first sublayer.
   - A subcontract theme declares exactly its leaves.
   - A named theme has no hash; duplicate names are rejected in one file and by the collector.
3. **Contract leaves.**
   - The same names from the processor, preeval and runtime paths.
   - `varName()`, `setVar()`, `assignVars()` and `createTheme()` on references with a fallback.
   - `naming: "hash"` gives the same names for two files that build one contract.
   - Cross-file static transform with `$default`.
4. **Parts.**
   - Classes with and without `minifyClassNames`, and in atomic output.
   - A part without base styles gets its class.
   - Same names from the path without the plugin.
   - The build checks, and the cross-file checks of the collector.
   - `@ts-expect-error` for an undeclared state.
   - Runtime 1.7 reads a definition built by 1.8.
5. **Variant attributes.** Defaults, boolean axes, and a collision with a state.
6. **Manifest.** Artifact snapshot, collector order, schema validation.
7. **Diagnostics.** A page per misordered case, a cross-origin stylesheet, adopted stylesheets, an
   `@import … layer()` and a shadow root.
8. **Cascade in a browser (section 1).** An unlayered application class wins over
   `dxp.components`.

## Follow-up

- One issue per section of the Decision.
- A wyw-in-js issue for the `raw` rule kind and the `token-contract-call` deprecation.
- Documentation: cascade, global themes, contract defaults and hashed names, parts and states,
  manifest, diagnostics.
- A 2.0 plan with typed handles for all recipes and the removals listed in Consequences.
