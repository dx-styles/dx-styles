# Styling manifest

A component library can publish one JSON file that says how others may style it: its public classes,
the selectors of its states, its custom properties and its themes. The library writes the file from
its own build. A documentation page, an editor or a test reads it and needs no dx-styles.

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

`globSync()` needs Node 22 or later. Any other way to list the files will do.

Publish the result as `<package>/styling-manifest.json`, so that tools find it, and leave the
metadata out:

```json
{
  "files": ["dist", "!dist/**/*.wyw-in-js.json", "styling-manifest.json"],
  "exports": { "./styling-manifest.json": "./styling-manifest.json" }
}
```

The text depends on what the library declares, and not on the names of its modules, their order, or
the tool that built them. So the file can be committed, and a review shows each change of a public
name. Give each theme a [`name`](./tokens-and-themes.md#theme-options): the class of one without a
name has a hash that changes when its module moves.

## The format

`StylingManifest`, a type of `dx-styles/manifest`, describes the file.

`blocks` has an entry for each component: a call of [`defineParts()`](./parts.md), with what the
calls of `extendParts()` add to it.

| Field | Value |
| --- | --- |
| `name` | The name of the block. |
| `extension` | `true` where another library declares the block. The entry has only what this library adds. |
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
| `className` or `selector` | The class of a `createTheme()`, or the selector of a `createGlobalTheme()`. |
| `sublayer` | The [sublayer](./wyw-integration.md#the-cascade-option) that holds it, in a build with `cascade`. The entries follow the order of the sublayers. |
| `condition` | A list of the at-rules that must all hold, the outermost first. Without it the entry always holds. |
| `variables` | The custom properties and their values. Regular properties are not in the file. |

`recipes` is empty in this version.

## Read the file

```ts
import manifest from "acme/styling-manifest.json" with { type: "json" };

const select = manifest.blocks.find(({ name }) => name === "acme-select");
const trigger = select?.parts.find(({ key }) => key === "trigger");

for (const { name, selector } of trigger?.states ?? []) {
  console.log(name, `.${trigger?.className}${selector}`);
}
// open .acme-select__trigger[data-state="open"]
```

- Within 2.x the file only gains fields. Ignore those that you do not know. A field that is absent is
  not recorded: it does not say that the library has no such thing. Only `stability` is different, as
  above.
- Copy the selectors, and do not build them from `attribute` and `value`.
- To find the properties of a component, look for its block in `contract` or in `declaredOn`. Group
  the others by `category`.
- Entries of `themes` on one target add up. The selector `.acme-dark` and the class `acme-dark` are
  one target.
- When two entries on one target set a property, the one in the later sublayer wins. In one sublayer
  it is the one whose condition holds. A value with `!important`, which stands in the text of the
  value, wins over one without it, and between two of them the earlier sublayer wins. Which of two
  conditions wins when both hold is not recorded, and neither is the winner of two targets on one
  element.
- A theme may set a property that `variables` does not have: one of an internal contract, or of
  another library. It is there so that the values of the others can be resolved, and is not for use.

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
value of an attribute may match.

A kit with alternatives on one selector, such as two `:root` themes of which an application loads
one, gets this error: give each theme a class or an attribute of its own, or call the collector once
for each set of files that an application loads together.
