# Getting Started

If you only use a library built with dx-styles, install that library and nothing from this page: see
[Use a library](./using-a-library.md).

To write styles, install dx-styles. Then set up the plugin that extracts them, with [Vite](#vite) or
[Next.js](#nextjs).

```sh
bun add dx-styles
```

dx-styles is tested with WyW 2.7.2 and later, and with TypeScript 5.8 and later. If you have dx-styles 1.x,
read [what changes in 2.0](./migration/from-1.x.md).

```ts
import { css } from "dx-styles";

export const root = css({
  display: "grid",
  gap: "12px",
});

// <div className={root} />
```

## Vite

```sh
bun add -d @wyw-in-js/vite
```

```ts
// vite.config.ts
import wyw from "@wyw-in-js/vite";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [wyw({ displayName: true, prefixer: false })],
});
```

- `displayName` puts the name of the constant into the class: `root_r1lfl5j6`.
- `prefixer: false` turns off WyW's own prefixes, such as `display: -ms-grid` for Internet Explorer. The
  production builds of Vite 8 and Next.js add the vendor prefixes that your target browsers need.
- A third key, `processors`, takes the [options of dx-styles](./wyw-integration.md), such as the cascade
  layer of a library.

## Next.js

```sh
bun add -d @wyw-in-js/nextjs
```

Pass one object to both loaders, that of Turbopack and that of webpack:

```js
// next.config.mjs
import { withWyw } from "@wyw-in-js/nextjs";

const wyw = { displayName: true, prefixer: false };

export default withWyw(
  { reactStrictMode: true },
  { turbopackLoaderOptions: wyw, loaderOptions: wyw },
);
```

- Turbopack needs Next.js 16.2 or later, where it is the default. In 16.0 and 16.1 the first build of a
  clean checkout stops at `Can't resolve './styles.wyw-in-js.module.css'`: run `next dev --webpack` and
  `next build --webpack` there. With Next.js 15, run `next dev` and `next build` without
  `--turbopack`: `create-next-app` 15 writes this flag into the scripts of `package.json`.
- With Turbopack an animation runs only in the module that declares it: see
  [Keyframes](./keyframes.md#nextjs-with-turbopack).
- With webpack, a file with styles is also built as a client file. So it cannot export `metadata` or
  `generateMetadata`, hold a `"use server"` action, or import what only a server file may, such as
  `server-only`, `next/headers`, `after` or `revalidatePath`. The build stops at a `"use client"` or a Client
  Component that you did not write. Put the styles of such a page or layout into a file of their own.

## A class without CSS

A class that starts with `dxs_` comes from a call that the plugin did not process: the element has no
styles, and the build reports nothing. In development the call warns in the console of the browser, and in
that of the server when the page is rendered there:

```text
dx-styles: css() ran at run time, so no CSS from the build backs what it returned. […] Called at […]
```

- Check that the config of your bundler has the plugin as above. The Angular CLI does not
  run it: see [Other frameworks](./publishing-a-library.md#other-frameworks).
- If it has, the call may be in a file that the plugin does not read, such as a `.svelte` file. Move it
  into a `.ts` module and import the class from there.
- If the plugin reads the file, it did not recognize the call. Import the function from `dx-styles` itself
  with an `import` statement, not from a module that exports it again, and call it by the name of the
  import, not through another variable.
- If the call is in a library, the library was published with it. See
  [Publishing a library](./publishing-a-library.md) for the build that a library needs. The plugin runs
  such a library as it is to compute your styles, so the warning can also appear in the output of the
  build, even with the plugin's option `transformLibraries`, which processes the library for the page only.

`keyframes()`, `recipe()`, `slotRecipe()`, `createVar()`, `createTheme()` and `createGlobalTheme()` warn
too. Each function warns once, about its first call: reload the page after a fix, or restart the server
if the warning was there. Tests and production builds print nothing.
