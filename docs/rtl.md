# RTL Authoring

Prefer logical CSS properties for layouts that follow document direction.

```ts
export const item = css({
  paddingInlineStart: "12px",
  insetInlineEnd: 0,
  textAlign: "start",
});
```

When a style object needs physical declarations and those declarations can be mirrored safely, mark
that subtree with `$rtl: true`.

```ts
export const arrow = css({
  $rtl: true,
  left: 0,
  marginLeft: "4px",
  paddingRight: "8px",
  textAlign: "left",
});
```

The extractor emits the authored declarations and a sibling `:dir(rtl) &` override in the same
selector or at-rule scope. The marker is stripped from emitted CSS.

Supported mirrored declarations:

- `paddingLeft` and `paddingRight`
- `marginLeft` and `marginRight`
- `left` and `right`
- `textAlign: "left"` and `textAlign: "right"`

Use `$noflip: true` to stop an inherited transform for a nested subtree.

```ts
export const icon = css({
  $rtl: true,
  paddingLeft: "8px",
  "&::before": {
    $noflip: true,
    left: 0,
  },
});
```

Shorthands, border families, transforms, shadows, arbitrary strings, and CSS variables stay under
explicit author control.

## Builds that rewrite `:dir()`

`$rtl` emits a `:dir(rtl)` selector. When a build targets a browser without `:dir()` (Chrome or Edge
before 120, Opera before 106, Samsung Internet before 25, Safari before 16.4, Firefox before 49, or
any Internet Explorer), Lightning CSS rewrites it into `:lang()` with a fixed list of right-to-left
languages, and the rule then follows the page's `lang` instead of its `dir`: under
`<html lang="en" dir="rtl">` nothing mirrors, and left-to-right content inside `lang="ar"` mirrors.
Vite, Next.js with Turbopack, Rsbuild and Parcel process CSS with Lightning CSS. Keep `:dir()` in
the application's build and in a library's own build, because a library build bakes the rewrite into
the CSS it publishes. Browsers without `:dir()` then skip the mirrored rule.

### Vite

Vite 8 minifies production CSS with Lightning CSS and targets Chrome 111 and Edge 111 by default, so
a default `vite build` rewrites `:dir()`. `vite dev` does not, unless `css.transformer` is
`"lightningcss"`. Use one of:

```ts
export default defineConfig({
  build: { cssTarget: ["chrome120", "edge120", "firefox114", "safari16.4", "ios16.4"] },
});
```

```ts
import { Features } from "lightningcss";

export default defineConfig({ css: { lightningcss: { exclude: Features.DirSelector } } });
```

or set `build: { cssMinify: "esbuild" }` and add `esbuild` to your dev dependencies. With pnpm, add
`lightningcss` too before importing `Features`.

### Next.js

With Turbopack, which `next build` uses by default, Next.js targets Chrome 111 and Edge 111 unless
the project has a browserslist, and rewrites `:dir()` in the stylesheets you import, such as a
component library's CSS. Add a browserslist without such browsers, for example in `.browserslistrc`:

```
chrome 120
edge 120
firefox 111
safari 16.4
```

or exclude the rewrite with Next.js's experimental `lightningCssFeatures` option in
`next.config.mjs`:

```js
import { withWyw } from "@wyw-in-js/nextjs";

export default withWyw({ experimental: { lightningCssFeatures: { exclude: ["dir-selector"] } } });
```

`next build --webpack` keeps `:dir()` unless `experimental.useLightningcss` is on.

### Rsbuild

Rsbuild targets Chrome 107 and Edge 107 by default and rewrites `:dir()` in development too. Set a
browserslist without such browsers (`output.overrideBrowserslist` or `.browserslistrc`), or:

```js
export default defineConfig({ tools: { lightningcssLoader: { exclude: { dirSelector: true } } } });
```

### Parcel

Parcel keeps `:dir()` in an application with no browserslist. A browserslist that includes a browser
without `:dir()` rewrites it. `defaults` currently does, because it includes Chrome 109; add
`not chrome < 120`, `not edge < 120`, `not safari < 16.4` and `not ios_saf < 16.4`. A list that
includes Internet Explorer, such as `last 2 versions`, also needs `not dead`.

### Tailwind CSS

Tailwind CSS v4 keeps `:dir()`, also in files you `@import` into its entry. The build tool around it
decides, as above.

A browserslist also sets the JavaScript targets of Next.js, Rsbuild and Parcel.

### Rules inside `:global()`

`$rtl` does not work in a rule inside `:global()`, whether it is set there or inherited from the top
of the style. WyW keeps only the selector inside `:global()`, so the generated override loses its
`:dir(rtl)` condition, and the mirrored values apply in every direction. In such a rule, write the
right-to-left values by hand as an `"&:dir(rtl)"` key, and set `$noflip: true` there if `$rtl` is
inherited. Put the selector inside a `":global()"` block: a nested key under a `:global(.acme-chip)`
key is dropped as well.

```ts
export const chip = css({
  ":global()": {
    ".acme-chip": {
      marginLeft: "8px",
      "&:dir(rtl)": { marginLeft: 0, marginRight: "8px" },
    },
  },
});
```

The build settings under "Builds that rewrite `:dir()`" apply to this key too.
