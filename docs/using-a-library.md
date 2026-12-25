# Use a library built with dx-styles

Install the library and import its components. You need no build plugin: each component brings its CSS.

```tsx
import "./layers.css"; // the order of your layers and those of the library, see below
import "acme/theme"; // a theme, if the library has an entry for it
import { Button } from "acme";
```

If the library has one stylesheet for all components, import that too: `import "acme/styles.css";`.

## The application's statement

The CSS of the library `acme` is in the cascade layer `acme`. CSS outside layers wins over every layer,
whatever the selectors. So your own CSS wins, but a reset such as `button { padding: 0 }` does too: put it
into a layer. As soon as you have layers of your own, write one statement with the order of all of them,
before all other CSS. A later name wins:

```css
/* layers.css */
@layer reset, acme, app;
@import "./reset.css" layer(reset);
```

Next.js with webpack, the default of Next.js 15, drops a stylesheet that is imported into a layer, and
nothing reports it. There, leave the `@import` out, write the rules of `reset.css` inside
`@layer reset { … }`, and import the file right after `layers.css`. Copy a reset that comes from a package
into such a file.

| You have | Statement |
| --- | --- |
| One library, and no layers of your own | none |
| A reset, and your CSS in the layer `app` | `@layer reset, acme, app;` |
| Two libraries | `@layer reset, acme, globex, app;` |
| Tailwind CSS v4 | `@layer properties, theme, base, acme, app, components, utilities;` |
| Tailwind CSS v4 and two libraries | `@layer properties, theme, base, acme, globex, app, components, utilities;` |
| `northwind`, which is built on `acme` | both, the base first: `@layer reset, acme, northwind, app;` |

- A layer that the statement leaves out wins over those that it names.
- With Tailwind, the statement stands above `@import "tailwindcss";` in the same file.
- If the library documents a statement with more layers, such as `acme-final`, take its order.

A missing or wrong statement breaks the page without an error. Some libraries report it in the console in
development, with [`checkCascade()`](./diagnostics.md).

## Where the statement goes

Import the file with the statement above everything that imports a component.

| Framework | Place of the statement | Setting |
| --- | --- | --- |
| Vite | first import of `src/main.ts` | |
| Vite with several HTML pages, or with the library in a chunk of its own | `<style>` element, first in the `<head>` of each page | |
| Next.js, App Router | first import of `app/layout.tsx` | |
| Next.js, pages router | first import of `pages/_app.tsx` | `transpilePackages: ["acme"]` |
| React Router | first import of `app/root.tsx` | `ssr: { noExternal: ["acme"] }` |
| SvelteKit | `<style>` element in `src/app.html`, above `%sveltekit.head%` | `ssr: { noExternal: ["acme"] }` |
| Nuxt | first entry of `css` in `nuxt.config.ts` | `vite: { ssr: { noExternal: ["acme"] } }` |
| Astro | `<style is:inline>` element, first in the `<head>` of the layout | `vite: { resolve: { noExternal: ["acme"] } }` |
| SolidStart | first import of `src/app.tsx` | `ssr: { noExternal: ["acme"] }` |
| Angular CLI | first entry of `styles` in `angular.json`, above the library's stylesheet | |

The setting is for the server, which cannot load CSS files from packages. Without it a page fails with
`Unknown file extension ".css"`, or in SolidStart never loads. Name every library in it, bases too.

A `<style>` element holds the statement alone: `<style>@layer reset, acme, app;</style>`. If a Content
Security Policy forbids inline styles, link a CSS file with the statement in its place.

## Restyle a component

Write CSS on the public names: custom properties, and the classes `acme-<component>` and
`acme-<component>__<part>`. The library's documentation has them, or its `styling-manifest.json`. Leave
classes with a hash alone: they change.

```css
/* app.css */
@layer app {
  /* a value of the light theme */
  :root:not(.acme-dark) {
    --acme-color-brand: rebeccapurple;
  }

  /* a value of one component */
  .acme-button {
    --acme-button-bg: crimson;
  }

  /* a part, a state of it and a variant */
  .acme-select__popup {
    padding: 8px;
  }
  .acme-select__popup[data-state="open"] {
    outline: 2px solid crimson;
  }
  .acme-select__popup[data-size="sm"] {
    padding: 4px;
  }

  /* a section with a theme of its own */
  section.acme-dark {
    background: var(--acme-color-surface);
    color: var(--acme-text);
  }
}
```

- **States.** `background: crimson` on `.acme-button` colors the disabled button too. Set the property that
  the button reads.
- **Themes.** A value on `:root` alone also wins over the theme class on `<html>`.
- **Sections.** A theme class sets custom properties, which the components inside read. The section itself
  needs a rule for its background and text.

To write such rules in `css()`, see [Style a part](./parts.md#style-a-part-from-an-application).

## Your own `css()` beside the library

Set up [dx-styles and its plugin](./getting-started.md), and put your styles into the layer `app` too:
without a layer they win over Tailwind's utilities.

```ts
// vite.config.ts
import wyw from "@wyw-in-js/vite";
import { dxStylesProcessors } from "dx-styles";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [
    wyw({
      displayName: true,
      prefixer: false,
      processors: dxStylesProcessors({ cascade: { layer: "app" } }),
    }),
  ],
});
```

A rule that you write in plain CSS in `@layer app` wins over your `css()`, whatever the selectors.

## Tests

```ts
// vitest.config.ts
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    css: true,
    environment: "jsdom",
    server: { deps: { inline: ["acme"] } },
  },
});
```

- `inline` lets Vitest load the CSS files that the library imports.
- `css: true` keeps their rules, which Vitest otherwise drops. A test that reads computed styles also needs
  jsdom 31 or later: older ones ignore rules in layers.

Jest loads neither CSS nor ES modules. Map CSS files to an empty module, and let Babel transform the
packages. That takes `@babel/preset-env@7` in a `babel.config.cjs`: a `.babelrc` does not reach packages.

```js
// jest.config.cjs
module.exports = {
  // style-stub.cjs: module.exports = {};
  moduleNameMapper: { "\\.css$": "<rootDir>/style-stub.cjs" },
  testEnvironment: "jsdom",
  // babel.config.cjs: module.exports = { presets: ["@babel/preset-env"] };
  transformIgnorePatterns: ["/node_modules/(?!(dx-styles|acme)/)"],
};
```
