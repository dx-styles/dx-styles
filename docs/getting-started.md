# Getting Started

If you only use a library built with dx-styles, install that library and nothing from this page: see
[Use a library](./using-a-library.md).

To write styles, install dx-styles. Then set up the plugin that extracts them, with [Vite](#vite) or
[Next.js](#nextjs).

```sh
bun add dx-styles
```

These pages describe 2.0, which is a prerelease: install it with `bun add dx-styles@next`. It is tested
with WyW 2.7.2 and later, and with TypeScript 5.8 and later.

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

- `displayName` puts the name of the constant into the class: `root_c6yov9j`.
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

- Turbopack needs Next.js 16, where it is the default. With Next.js 15, run `next dev` and `next build`
  without `--turbopack`: `create-next-app` 15 writes this flag into the scripts of `package.json`.
- With Turbopack an animation runs only in the module that declares it: see
  [Keyframes](./keyframes.md#nextjs-with-turbopack).
- With webpack, a file with styles is also built as a client file. So it cannot export `metadata` or
  `generateMetadata`, hold a `"use server"` action, or import what only a server file may, such as
  `server-only`, `next/headers`, `after` or `revalidatePath`. The build stops at a `"use client"` or a Client
  Component that you did not write. Put the styles of such a page or layout into a file of their own.

## A class without CSS

A class that starts with `dxs_` comes from a file that the plugin did not see: the element has no
styles, and the build reports nothing. Check that the config of your bundler has the plugin as above.
