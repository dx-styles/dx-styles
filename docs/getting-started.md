# Getting Started

If you only use a library built with dx-styles, install that library and nothing from this page: see
[Use a library](./using-a-library.md).

To write styles, install dx-styles. Then set up the plugin that extracts them, with [Vite](#vite) or
[Next.js](#nextjs).

```sh
bun add dx-styles
```

These pages describe 2.0, which is a prerelease: install it with `bun add dx-styles@next`.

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

With Turbopack, the default of Next.js 16, an animation runs only in the module that declares it: see
[Keyframes](./keyframes.md#nextjs-with-turbopack).

## A class without CSS

A class that starts with `dxs_` comes from a file that the plugin did not see: the element has no
styles, and the build reports nothing. Check that the config of your bundler has the plugin as above.
