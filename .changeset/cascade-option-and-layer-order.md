---
"dx-styles": major
---

Add the `cascade` option and order the library's sublayers whatever module loads first.

- `cascade` (`layer`, `sublayers`, `after`, `preprocessor`) puts a library's CSS in its own layer with the roles `tokens < themes < components`: `createTheme()` classes go to `<layer>.themes`, `css()`, `recipe()` and `slotRecipe()` rules to `<layer>.components`, and `@layer reset { … }` inside a style to `<layer>.components.reset`. Every CSS module opens with the order statement, such as `@layer acme.tokens, acme.themes, acme.components;`. A kit built on other kits lists their layers in `cascade.after`, which the build reads from the `"dx-styles": { "layers": [...] }` field that each kit publishes in its `package.json`; a reader ignores keys of that field it does not know. Under `cascade`, the at-rule and `:global()` keys that the preprocessor cannot carry are build errors that name the fix. The 1.x `layer` option keeps its output.
- The `$rtl` override moves into the element's own selector: `.x:dir(rtl)` and `.x:dir(rtl)::before` instead of `:dir(rtl) .x`, so it follows the element's own direction. Snapshot tests of `$rtl` output change.
- With WyW's `classNameSlug` unset, every hashed name now takes the package name and the module's path within the package into its hash, so every hashed name of a build differs from 1.x. Set `classNameSlug` to keep other names; a kit whose versions may share a page sets it with its package name and major version.
- An unknown key under `processors.dxStyles` is a build error that lists the known keys. Remove or correct the key.
- `dxStylesProcessors(options)` types the build config: `wyw({ processors: dxStylesProcessors({ cascade: { layer: "acme" } }) })`. `import "dx-styles"` no longer adds `dxStyles` to WyW's options type; a 1.x config written as a plain literal still compiles.
