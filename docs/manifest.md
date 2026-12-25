# Styling manifest

A component library can publish one JSON file that says how others may style it: its public classes,
the selectors of its states and variants, its custom properties and its themes. The library writes the
file from its own build. A documentation page, an editor or a test reads it and needs no dx-styles.

**The format of the file is experimental.** A minor release of 2.x may rename or remove a field. The
`version` in the file then goes up, and the changelog says what to change in a reader. The function
`collectStylingManifest()` is stable.

## Write the file

Build the library with `outputMetadata: true` in the options of WyW's Vite plugin, or with
`--output-metadata` in WyW's CLI. The build then writes a `.wyw-in-js.json` file for each module that
calls dx-styles, and its JavaScript and CSS stay as they are. After the build, collect the files:

```js
import { globSync, readFileSync, writeFileSync } from "node:fs";
import { collectStylingManifest } from "dx-styles/manifest";

const files = globSync("dist/**/*.wyw-in-js.json").map((file) =>
  JSON.parse(readFileSync(file, "utf8")),
);

writeFileSync("styling-manifest.json", JSON.stringify(collectStylingManifest(files), null, 2));
```

`globSync()` needs Node 22 or later. Any other way to list the files will do. List those of one fresh
build:

- Empty the output folder first. WyW's CLI leaves the metadata of a module that is gone, and the
  collector cannot tell.
- A build with several output folders, such as `dist/es` and `dist/cjs`, writes the metadata into
  each. List one folder.

Publish the result as `<package>/styling-manifest.json`, so that tools find it, and leave the
metadata out:

```json
{
  "files": ["dist", "!dist/**/*.wyw-in-js.json", "styling-manifest.json"],
  "exports": { "./styling-manifest.json": "./styling-manifest.json" }
}
```

The text depends on what the library declares, and not on the order of the files, the machine or the
tool. So the file can be committed, and a review shows each change of a public name. Some names hold
the name of their constant and a hash of the path of their module and the place of their call in it,
and change with each of these: the class of a theme without a
[`name`](./tokens-and-themes.md#theme-options), and the names of `keyframes()` and `createVar()` in
themes and defaults.

Give the contract of a component the name of its block as `prefix`, or list the parts in
`declaredOn`. A reader finds the properties of the component by either.

## The format

`StylingManifest`, a type of `dx-styles/manifest`, describes the file.

`blocks` has an entry for each component: a call of [`defineParts()`](./parts.md), with what the
calls of `extendParts()` add to it.

| Field | Value |
| --- | --- |
| `name` | The name of the block. |
| `extension` | `true` where another library declares the block. The entry has only what this library adds. Without it, the block is this library's own; the same holds for a part. |
| `parts` | A list of `{ key, className, states }`. A part with `extension: true` is the other library's, and only the states are new. |

A state of a part has these fields:

| Field | Value |
| --- | --- |
| `name` | The name of the state. |
| `selector` | What to write after the class of the part: `[data-state="open"]` gives `.acme-select__trigger[data-state="open"]`. |
| `values` | A list of `{ value, selector }`, for a state with a list of values. The `selector` of the state then matches any of them. |
| `attribute`, `value` | What a test sets on the element. Without `value` and `values`, the state is the presence of the attribute. A state on a selector has neither. |

`variables` has an entry for each custom property of the
[contracts](./tokens-and-themes.md#describe-the-properties) that are not internal.

| Field | Value |
| --- | --- |
| `name`, `contract` | The property, and the prefix of its contract. |
| `default` | What the library uses where nobody sets the property. |
| `description`, `category`, `deprecated` | As the contract has them. |
| `stability` | Such as `"experimental"`. A property without it is stable. |
| `declaredOn` | Where the library's own styles may set the property: `"themes"`, or `{ block, part }` for the element of a part. A value that you set further out ends there, so set yours on the same element. `[]` means nowhere. |

`themes` says what a theme sets on one target under one condition.

| Field | Value |
| --- | --- |
| `className` or `selector` | The target: `acme-dark` for a class, from `createTheme()` or `createGlobalTheme(".acme-dark", …)`, and the selector for any other. |
| `sublayer` | The [sublayer](./wyw-integration.md#the-cascade-option) that holds it, in a build with `cascade`. The entries follow the order of the sublayers. |
| `condition` | A list of the at-rules that must all hold, the outermost first. Without it the entry always holds. |
| `variables` | The custom properties and their values. Regular properties are not in the file. |

`recipes` has an entry for each [recipe over parts](./parts.md#recipes-over-parts). A recipe without
parts is not in the file.

| Field | Value |
| --- | --- |
| `block` | The name of the block, which may be another library's. |
| `parts` | The parts that the recipe styles, as `{ key, className }`. One with `variantAttributes: true` [carries the variants as attributes](./parts.md#variants-as-attributes). |
| `variants` | A list of `{ axis, default, values }`. `default` is the value of a component that chooses none. Without it, such a component has none of the values. |
| `values` | A list of `{ value, selector }`. The `selector` stands after the class of a part with `variantAttributes`: `[data-size="md"]` gives `.acme-select__popup[data-size="md"]`. |

A value has no `selector` where no part carries the attributes. In an axis without a default, a `false`
that is the absence of the attribute has none either: the attribute is also absent where nothing is
chosen.

## Read the file

```ts
import type { StylingManifest } from "dx-styles/manifest";
import json from "acme/styling-manifest.json" with { type: "json" };

const manifest = json as unknown as StylingManifest;
const select = manifest.blocks.find(({ name }) => name === "acme-select");
const trigger = select?.parts.find(({ key }) => key === "trigger");

for (const { name, selector } of trigger?.states ?? []) {
  console.log(name, `.${trigger?.className}${selector}`);
}
// open .acme-select__trigger[data-state="open"]
```

TypeScript infers the type of the JSON from this one file, without the fields that it happens not to
have, so use `StylingManifest` in its place. Only this type comes from dx-styles.

- Check `version`, which is `1`, and stop at one that you do not know. Within one version the file only
  gains fields. Ignore those that you do not know. An absent field, where the tables above give it no
  meaning, is not recorded: it does not say that the library has no such thing.
- Copy the selectors, and do not build them from `attribute` and `value`.
- To find the properties of a component, look for its block in `contract` or in `declaredOn`. Group
  the others by `category`. A block in `declaredOn` that the file does not have is another library's,
  and its class is in the manifest of that library.
- Entries of `themes` on one target add up.
- When two entries of one file on one target set a property, the one in the later sublayer wins. In
  one sublayer it is the one whose condition holds. A value with `!important`, which stands in the
  text of the value, wins over one without it, and between two of them the earlier sublayer wins.
  Which of two conditions wins when both hold is not recorded, and neither is the winner of two
  targets on one element.
- Do not compare the sublayers of two files. The values of a kit with
  [`cascade.after`](./wyw-integration.md#a-kit-built-on-another-kit-cascadeafter) win over those of
  the kits that it is built on, but not over their values with `!important`.
- A theme may set a property that `variables` does not have: one of an internal contract or of none,
  or of another library. It is there so that the values of the others can be resolved, and is not for
  use.
- The value `var(--dx-styles-empty,)` is the [empty value](./tokens-and-themes.md#empty-values).

## Names that stand for two things

The file cannot say which of two declarations an application gets, so the collector stops and lists
every one:

```text
dx-styles collectStylingManifest() found names that are declared twice:
- the block "acme-select": defineParts() in src/a.ts and in src/b.ts
- the property --acme-gap on :root: createGlobalTheme() in src/dark.ts and in src/light.ts
```

It stops at two blocks or two named themes of one name, a property that two contracts declare in
different ways or that an internal and a public one share, and a property that two theme calls set
on one target in one sublayer. Over several calls that add to one block, it also stops at a part
with two classes, a class on two parts, a state in two ways on one part, and two states that one
value of an attribute may match. It stops at a variant of a recipe that writes the attribute of a state
that an extension in another module puts on the part.

A kit that sets its defaults on `:root` and their dark values in a second call on `:root`, in a
`@media` block, gets this error. Put the block into the `extra` of the first call, or with `cascade`
into a later sublayer: see [Which theme wins](./tokens-and-themes.md#which-theme-wins).

A kit with alternatives on one selector, such as two `:root` themes of which an application loads
one, gets it too: give each theme a class or an attribute of its own, or call the collector once for
each set of files that an application loads together.

Two extensions that add one part with one class are read as one shared part. Two recipes that style one
state of a part are not compared.
