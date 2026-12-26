---
"dx-styles": major
---

Add the `cascade` option, which puts the CSS of a library into a cascade layer of its own, in one order whatever module loads first.

- `processors: dxStylesProcessors({ cascade: { layer: "acme" } })` in WyW's config writes themes to `acme.themes`, styles and recipes to `acme.components`, and `@layer reset { … }` inside a style to `acme.components.reset`. Every CSS module opens with `@layer acme { @layer tokens, themes, components; }`. `sublayers` adds names of your own to this list, and a kit built on other kits names their layers in `after`. See [The cascade option](https://github.com/dx-styles/dx-styles/blob/main/docs/wyw-integration.md#the-cascade-option).
- `cascade` is for the semantic output. The option `layer` of 1.x still works, but not beside it. Under `cascade` a selector key with `:global(` other than a `":global()"` block, and an at-rule key that a build would turn into wrong CSS, are errors that name the fix.
- **Breaking:** an unknown key under `processors.dxStyles` is a build error that lists the known keys. 1.x ignored it. Remove or correct the key.
- **Breaking:** no layer may be named `revert-rule`, which is a CSS-wide keyword.
- `dxStylesProcessors()` types the options. `import "dx-styles"` no longer adds them to WyW's types. A config of 1.x written as a plain literal still compiles.
