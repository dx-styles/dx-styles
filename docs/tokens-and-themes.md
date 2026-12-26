# Tokens and Themes

Create a token contract with an explicit custom-property prefix.

```ts
import { createTheme, createTokenContract } from "dx-styles";

export const tokens = createTokenContract(
  {
    color: {
      bg: null,
      fg: null,
      accent: null,
    },
    radius: {
      md: null,
    },
  },
  { prefix: "app" },
);
```

Use contract values in styles:

```ts
import { css } from "dx-styles";

export const card = css({
  backgroundColor: tokens.color.bg,
  borderRadius: tokens.radius.md,
  color: tokens.color.fg,
});
```

Create a theme class from the full contract:

```ts
export const darkTheme = createTheme(tokens, {
  color: {
    bg: "#10131a",
    fg: "#f5f7fb",
    accent: "#7c8cff",
  },
  radius: {
    md: "8px",
  },
});
```

Put the class on `<html>`, and the whole page has the theme. On an element inside the page, it does
not reach a popup that a portal puts outside that element: give the popup the class too.

A theme sets every leaf that has no default. A leaf with a [default](#defaults) may be left out: the
theme then declares nothing for it. A group may not: write `{}` for one in which the theme sets
nothing. With [`partial: true`](#theme-options) a theme may leave out any leaf and any group.

A value goes into the CSS as written, and one that can take the CSS after it along is an error, such
as `"calc(1px"` or `"https://acme.example"`. The rules are those of a string in
[`extra`](#extra-declarations). A value that reads the property of its own leaf, such as
`accent: tokens.color.accent`, is an error too, since CSS gives such a property no value: write the
value itself, leave the leaf out of a partial theme, or write `"initial"` where it has a default.

A key that the contract does not have is a type error in an object literal. At run time and in the
build it is ignored.

An object that holds several contracts, or leaves of them, is a contract too, for themes, styles and
`assignVars()`: `createTheme({ color, space }, { color: { … }, space: { … } })`, or
`const card = { surface: tokens.color.bg, ...cardVars }`.

## Theme options

`createTheme()` takes options as its third argument:

```ts
export const contrast = createTheme(
  tokens,
  { color: { accent: "#ffd400" } },
  {
    name: "acme-contrast",
    partial: true,
    extra: { colorScheme: "dark", "@media (forced-colors: active)": { borderWidth: "2px" } },
  },
);
// .acme-contrast { --app-color-accent: #ffd400; color-scheme: dark; @media … { border-width: 2px; } }
```

| Option | What it does |
| --- | --- |
| `name` | The class of the theme, as written: no hash, and `minifyClassNames` keeps it. Without a name the class is hashed, and moving the call may change it. |
| `partial` | `true` lets the theme leave out any leaf. It declares only what it is given. |
| `sublayer` | The [sublayer](./wyw-integration.md#extra-sublayers) that holds the theme, for a library built with `cascade`: `"themes"`, the default, or one declared between `"themes"` and `"components"`. |
| `extra` | More declarations of the theme's rule. |

Any other key is an error. So are a partial theme that declares nothing and a `sublayer` in a build
without `cascade`. Without the plugin `createTheme()` gives the same errors, except where only a build
knows the answer: which sublayers the library declares, and which other themes a file has.

### Theme names

Name a theme whose class applications write in their markup, and start the name with the prefix of
the library. A name holds letters, digits, `-`, `_` and the non-ASCII characters that a CSS
identifier allows. It starts with no digit, no `-` before a digit, and no `--`. A name with the form
of an [atomic class](./atomic-output.md), such as `dx-39_vtc9dhbe`, is an error, since `cx()` would
drop it or another class.

Two themes of one file with one name are a build error. Between files dx-styles does not look for
one: both rules then apply to the class. Nor does it compare a name with the classes that WyW makes.
They hold a hash, unless the WyW option `classNameSlug` leaves it out. With `"[title]"` a theme
named `dark` and `export const dark = css({ … })` in one file have one class, and only the later
rule is built.

### Extra declarations

`extra` takes CSS properties, custom properties, and `@media`, `@supports` and `@container` blocks of
them, nested to any depth. A result of `assignVars()` or `setVar()` fits in, for the leaves of this or
another contract:

```ts
export const dark = createTheme(tokens, darkValues, {
  name: "acme-dark",
  extra: {
    ...setVar(cardVars.raised, "initial"),
    colorScheme: "dark",
    "@media (prefers-contrast: more)": assignVars(tokens, { color: { fg: "#ffffff" } }),
  },
});
```

The rule holds the values first, then the declarations of `extra`, then its blocks, whatever the
order of the keys. So a declaration of `extra` wins over a value of the same property, and one in a
block wins where its condition holds. Of two such blocks the later one wins.

To set a property by its reference, write `...setVar(ref, value)`, as above. TypeScript refuses
`[varName(ref)]: value` in `extra`, since it takes a computed key for any string.

A value is a string or a number, not a list as in `css()`. As there, `undefined`, `null` and `false`
declare nothing, and a number on a CSS property gets `px` where the property takes a length. A
selector is an error, and so is any other at-rule.

Write a CSS property in camel case, `lineHeight`, and the name of a block in lower case with a space
after it, `"@media (min-width: 40em)"`. Conditions, custom property names and strings go into the
CSS as written, and one that can take the CSS after it along is an error. So a condition or a string
closes its brackets and strings, and has no `;` outside brackets. Outside strings and `url()` it has
no comment, `//`, `{`, `}` or `@`, and it ends an escape such as `\e900` with a space. A condition
has no `;` in brackets either. It holds an `@` only as `"@supports at-rule(@starting-style)"`, or
with `not` before `at-rule()`: nest blocks to combine it with another condition. Browsers read more
than that right, but a build uses stylis by default:

- stylis reads a comment in `https://acme.example`. Write it in quotes or in `url()`.
- stylis takes the character after an escape of fewer than six hex digits into it, even the `;`. Write
  `"\\e900 "`: the space belongs to the escape and changes nothing in browsers.

dx-styles does not check that browsers know a condition or a value.

### Calls inside a theme

A build evaluates each `createTheme()` call once, where it stands.

- Bind the result of `keyframes()`, `createVar()`, `css()`, `createTokenContract()` or another
  `createTheme()` to a constant before a theme uses it:

  ```ts
  const fadeIn = keyframes({ from: { opacity: 0 } });
  export const calm = createTheme(motionVars, { enter: fadeIn }, { name: "acme-calm" });
  ```

  Written in place, such a call may give the theme another name than the build does, and nothing
  reports it: the theme then names an animation that no rule defines. In the contract or the values
  its argument may also take the place of the options, and the build fails with an error such as
  `unknown option "from"`. `assignVars()` and `setVar()` may stand in place, as in the example
  above.

- Call `createTheme()` at the top of a module, once for each theme. In a function that takes the
  values as parameters, in a callback and in a `for` loop, the build fails with "This identifier
  cannot be used in the template". In a `while` loop it makes one class for every pass, with no
  message. Make the values in a function, and pass its result:

  ```ts
  export const ocean = createTheme(tokens, brandValues("#0b7285"), { name: "acme-ocean" });
  export const forest = createTheme(tokens, brandValues("#2b8a3e"), { name: "acme-forest" });
  ```

### Types of theme values

A leaf of a theme takes a string or `0`, in the types as in the build (see [Numbers](#numbers)).

- `ThemeValuesOf<typeof tokens>` and `PartialThemeValuesOf<typeof tokens>` type a palette. A
  `PartialThemeValuesOf` palette fits a partial and a global theme and `assignVars()`. One typed
  `PartialValuesOf` or `PartialContractValues` may hold numbers, so it does not fit a theme.
- TypeScript widens a `0` in a constant to `number`. Write `"0"`, or end the object with `as const`.
  It widens `partial: true` to `boolean`: end options in a constant with `satisfies ThemeOptions`.
- Options typed `ThemeOptions` may hold `partial: true`. A helper that is generic over
  `TokenContract<T>`, and a call that leaves out a leaf with a default, take
  `Omit<ThemeOptions, "partial">`.

## Global themes

`createGlobalTheme()` writes values on a selector and makes no class. A library writes its defaults
with it, and themes that an attribute or a media condition switches:

```ts
// tokens.ts
const contract = createTokenContract({ color: { bg: null, fg: null } }, { prefix: "acme" });
export const tokens: typeof contract = createGlobalTheme(":root", contract, {
  color: { bg: "#ffffff", fg: "#18181b" },
});

// dark.ts
createGlobalTheme('[data-acme-theme="dark"]', tokens, darkValues, {
  sublayer: "themes",
  extra: { colorScheme: "dark" },
});
```

The call returns its contract, and the build writes the contract in its place:
`export const tokens = contract;`. The annotation is optional and keeps the declaration file from
listing every leaf again.

In an application, import such a module bare, `import "./tokens";`, once, for example in its entry.
An import of `tokens` that only styles read does not bring the rule: the build puts the references
into the CSS and removes the import. A library needs more: see
[The CSS of a theme](./publishing-a-library.md#the-css-of-a-theme).

- **Contract.** Write a name or a chain of members, such as `tokens` or `tokens.color`. Any other
  expression is a build error: bind it to a constant first.
- **Values.** Any leaf may be left out, as with `partial: true`. For a check that a theme gives every
  leaf, end the values with `satisfies ThemeValuesOf<typeof tokens>`. A call that declares nothing is
  an error.
- **Options.** [`extra`](#extra-declarations) is that of `createTheme()`. `sublayer` names the
  [sublayer](./wyw-integration.md#extra-sublayers) in a library built with `cascade`: `"tokens"`, the
  default, or any other that is declared before `"components"`. Any other option is an error.

The errors are the same without the plugin, except those that only a build knows. As with
`createTheme()`, [bind other calls of dx-styles to a constant first](#calls-inside-a-theme), and call
it at the top of a module.

Plain CSS that reads the properties needs the [defaults](#defaults) of a contract on `:root`. Put
only plain defaults there: one that reads another leaf no longer follows a theme below `<html>`.

```ts
const tokens = createTokenContract({ bg: { $default: "#ffffff" } }, { prefix: "acme" });

const defaultsOf = <T extends object>(contract: T): ThemeValuesOf<T> =>
  Object.fromEntries(
    Object.entries(contract).map(([key, leaf]) => [
      key,
      typeof leaf === "string" ? parseVarRef(leaf)?.fallback : defaultsOf(leaf),
    ]),
  ) as ThemeValuesOf<T>;

createGlobalTheme(":root", tokens, defaultsOf(tokens));
```

### Which theme wins

In the sublayer `tokens` a global theme loses to every theme class of its library. There a theme on
an attribute or a class also ties with the defaults on `:root`, and the one that loads last wins:
give such a theme `sublayer: "themes"`. In `themes` it ranks like a class of the same specificity,
and dx-styles promises no order between two equal ones. A theme that must win over the others of the library on the
same element goes in a later sublayer, such as `contrast`:

```ts
createGlobalTheme(":where(:root)", tokens, {}, {
  sublayer: "contrast",
  extra: { "@media (prefers-contrast: more)": assignVars(tokens, contrastValues) },
});
```

It does not win over a theme on an inner element, nor over a theme of a kit that is built on the
library. Put the block into the `extra` of such a theme as well.

With the option `layer`, or with neither option, defaults and theme classes share one layer or none.
Write the defaults on `:where(:root)` there. It has no specificity, so a theme class on `<html>` wins
whatever loads first; on `:root` they tie. A second rule on `:where(:root)`, such as the one above,
ties with the defaults. So put the values of a media condition into the `extra` of the defaults and
of each theme, where they follow the values of the call.

A kit built on the library has a later layer, so its global themes win over every theme of its base
on the same element, theme classes too. Its brand on `:root` would also replace the base's dark
values on `<html>`. So the kit writes the brand again for each mode of its base:

```ts
import { tokens } from "acme";
import { createGlobalTheme } from "dx-styles";

createGlobalTheme(":root", tokens, { color: { accent: "#0f766e" } });
createGlobalTheme('[data-acme-theme="dark"]', tokens, { color: { accent: "#5eead4" } }, {
  sublayer: "themes",
});
```

Two calls on one selector both apply. To add declarations to a named theme of the library or of a
kit it is built on, write a global theme on its class, with `sublayer: "themes"`:
`createGlobalTheme(".acme-dark", …)`.

### Selectors

A selector goes into the CSS as written, a list too: `":root, .acme-light"`. One that can take the
CSS after it along, or lose its own rule in the build, is an error. So it closes its brackets and
strings, has no empty item in its list and no `:global(`. Outside strings it has no comment, `@`,
`{`, `}`, `;`, `!`, `&` or `/`, does not start with `--`, and ends an escape such as `\e900` with a
space. dx-styles does not check that browsers know the selector: they drop the rule of `.1a` with no
message.

Write a class as text. The result of `css()` or `createTheme()` is an object while the build runs, so
`` `.${dark}` `` is an error in a build: give the theme a `name`, and write that.

### Modes with `light-dark()`

Defaults may hold both modes, and a theme then only sets `color-scheme`:

```ts
export const tokens: typeof contract = createGlobalTheme(
  ":root",
  contract,
  { color: { bg: "light-dark(#ffffff, #18181b)", fg: "light-dark(#18181b, #e4e4e7)" } },
  { extra: { colorScheme: "light" } },
);
export const dark = createTheme(tokens, {}, {
  name: "acme-dark",
  partial: true,
  extra: { colorScheme: "dark" },
});
```

A build for older browsers lowers `light-dark()`: Lightning CSS does so at the default targets of
Vite 8, in the build of the application too. Then:

- Without `colorScheme` on `:root` the tokens hold no colour.
- With it, a mode class works on `<html>` only. Below it, the class changes nothing, since the tokens
  took their colour on `:root`.

Raise the CSS targets to browsers that know `light-dark()` in both builds, or write the values of
each mode in a theme of its own, which works everywhere.

A default that reads another leaf, such as `surface: contract.color.bg`, takes its colour on `:root`
in every build. So a theme below `<html>` that sets `bg` sets `surface` again.

A theme that works in both modes, such as an accent, holds `light-dark()` values too. For values that
are not colours, let each mode [empty](#empty-values) one of two properties:

```ts
const mode = createTokenContract({ light: null, dark: null }, { prefix: "acme-mode" });
createGlobalTheme(":root", mode, { light: "initial", dark: emptyValue });
const darkMode = assignVars(mode, { light: emptyValue, dark: "initial" }); // for `extra` of a dark theme

const byMode = (light: string, dark: string) =>
  `${fallbackVar(mode.light, light)} ${fallbackVar(mode.dark, dark)}`;
export const soft = createTheme(tokens, { radius: { md: byMode("8px", "2px") } }, { partial: true });
```

Put the class of such a theme on the element with the mode or inside it.

## Leaves

A leaf of the shape is `null`, a name, or an object whose keys all start with `$`:

```ts
export const buttonVars = createTokenContract(
  {
    bg: { $default: tokens.color.accent },
    radius: { $default: "4px", $description: "Corner radius of the button." },
    padding: { inline: { $name: "padding-x", $default: "12px" } },
    shadow: null,
  },
  { prefix: "acme-button" },
);
```

| Leaf | Reference |
| --- | --- |
| `buttonVars.bg` | `var(--acme-button-bg, var(--app-color-accent))` |
| `buttonVars.radius` | `var(--acme-button-radius, 4px)` |
| `buttonVars.padding.inline` | `var(--acme-button-padding-x, 12px)` |
| `buttonVars.shadow` | `var(--acme-button-shadow)` |

An object without `$` keys is a group. An object that mixes both, and a `$` key that dx-styles does
not know, are build errors.

### Defaults

`$default` goes into every reference to the leaf, so a component renders without a theme, and an
application changes one value by setting one custom property. A default is a string or `0`. It may
be another leaf: its reference goes in whole, with its own default.

A default must be a complete fallback of `var()`: `"1px !important"`, `"a)b"`, `"x; y"` and `""` are
errors. So is a default with a `var()` that is no valid reference, such as `"var(acme-fg)"`, since
browsers then drop every declaration that reads the leaf. For a default that is empty on purpose,
use [`emptyValue`](#empty-values).

### Names

The name of a leaf is its path: `--<prefix>-<key>-<key>`. A string leaf or `$name` replaces the
path: `"gap"` gives `--<prefix>-gap`, `"--gap"` gives `--gap`, and `""` keeps the path. A path that
starts with `--` gets no prefix: `{ "--brand": { fg: null } }` gives `--brand-fg`.

Prefixes, keys and names hold only the characters that a CSS identifier allows without escapes:
letters, digits, `-`, `_` and most non-ASCII letters. Any other character is an error.

Two options change how names are made:

- `case: "kebab"` writes the keys in kebab case: `bgHover` gives `--acme-button-bg-hover`,
  `URLColor` gives `url-color`, `bgOn2` gives `bg-on2`, `size2XL` gives `size2-xl`, and `step10` stays
  `step10`. For another form set a `$name`, or write a group: `{ size: { "2xl": null } }`. The keys of a
  path that starts with `--` are converted too. The prefix and explicit names stay as written.
- `naming: "hash"` makes the name from a hash of the prefix and the keys, for properties that only
  the library's own rules use: `bgHover` gives `--acme-button-blpjn6`. The keys may then hold any
  character, and a path that starts with `--` is hashed like any other. The hash takes nothing else
  in, so give each hashed contract a prefix that names it: `acme-button`, not the library's `acme`.
  Two contracts that share a prefix and a path share the property.

Two leaves of one contract that get one kebab or hashed name are a build error, and so is a hashed
name that another contract of the same file has. Set a `$name` on one of them. Other names are not
compared: two leaves with one `$name` share the property, and a theme that sets both keeps the value
of the later leaf.

The names are part of what a library publishes: a name that these rules give does not change within 2.x.
A key that is an error today may get a name in a later 2.x.

## Describe the properties

These options describe the properties of a contract to tools and people: the
[styling manifest](./manifest.md) of the library has them. They change neither the CSS nor a name.
dx-styles checks the form of the values, and a wrong one is a build error. It does not check what
they say: a theme that sets a property against its `declaredOn` list builds with no message.

```ts
export const toolbarVars = createTokenContract(
  { gap: { $default: "4px", $description: "Space between the items." } },
  { prefix: "acme-toolbar", category: "Spacing", declaredOn: ["themes"] },
);
```

| Option | Leaf key | Value |
| --- | --- | --- |
| `category` | `$category` | A heading for reference docs, in the library's own words. |
| `stability` | `$stability` | `"stable"` (the default) or `"experimental"`. |
| `deprecated` | `$deprecated` | `true`, or a message that names the replacement. |
| `declaredOn` | `$declaredOn` | Where the library's own styles may declare the property: `"themes"` for theme calls, and the handles of [parts](./parts.md). `[]` means nowhere. |
| `internal` | | `true` for a contract that is private to the library: the manifest leaves it out. The default is `true` with `naming: "hash"` and `false` otherwise. |
| | `$description` | What the property does. |

A leaf key replaces the option of the contract for that leaf. An option that dx-styles does not know
is a build error.

## References

A leaf is a string that is exactly one `var()` reference. These functions read and build references,
in styles and at run time:

- `varName(ref)` gives the name of the property.
- `parseVarRef(ref)` gives `{ name, fallback }`, or `null` for a string that is not one reference.
- `fallbackVar(ref, ...fallbacks)` puts each fallback into the innermost reference:

```ts
fallbackVar(buttonVars.shadow, tokens.color.fg, "black");
// var(--acme-button-shadow, var(--app-color-fg, black))

fallbackVar(buttonVars.bg, "blue");
// var(--acme-button-bg, var(--app-color-accent, blue))
```

A fallback that is a plain value ends the chain: another one after it is an error.

`varName()`, `setVar()` and `assignVars()` read the name of a leaf and do not look at the text after
its comma, which the build of the contract has checked. So they stay cheap on every render, and a
page that only calls them loads no parser. They throw only where they find no name, as in
`var(--a b)`; `var(--a, 4px) var(--b, 8px)` gives them `--a`. `createTheme()` and the first argument
of `fallbackVar()` take exactly one complete reference, and any other string is an error there.
`parseVarRef()` gives `null` for it.

## Numbers

A custom property has no type, so dx-styles cannot know the unit of a number. A number other than
`0` on a custom property is an error in themes, styles and `keyframes()` frames, and in `$default`
and `fallbackVar()`. Write `"8px"` for a length, or `"8"` where the property is read as a number,
such as a font weight, a line height, a `z-index` or a factor in `calc()`.

Write `"0px"`, not `0`, for a length that `calc()` reads: CSS does not take a plain `0` as a length
there.

## Empty values

`emptyValue` is the empty value of a custom property. With it a custom property switches a
declaration on and off, which is known as a space toggle:

```ts
import { createTokenContract, css, emptyValue, setVar } from "dx-styles";

const cardVars = createTokenContract({ raised: null }, { prefix: "acme-card" });

export const card = css({ boxShadow: `${cardVars.raised} 0 1px 2px rgb(0 0 0 / 0.3)` });
export const raised = css(setVar(cardVars.raised, emptyValue));
export const flat = css(setVar(cardVars.raised, "initial"));
```

While `--acme-card-raised` is empty, the shadow is what stands after it. While it is `initial` or
not set, the whole declaration is invalid and the card has no shadow.

`emptyValue` is a reference to `--dx-styles-empty`, a property that nothing may declare. dx-styles
reports a declaration of it as an error. An empty string is no empty value: `"--x": ""` declares
nothing.
