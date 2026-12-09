---
"dx-styles": major
---

Move the WyW processors to a new package, `@dx-styles/wyw`. The dependencies of `dx-styles` are now `csstype` alone, so a project that depends on dx-styles no longer gets WyW, `stylis` and their dependencies among its production dependencies, nor in the license reports made from them.

To update, install `@dx-styles/wyw` as a dev dependency at the version of `dx-styles`, next to your WyW integration:

```sh
npm install dx-styles@2
npm install -D @dx-styles/wyw@2
```

Without it the build fails with `Cannot find module '@dx-styles/wyw/processors/css.manifest.json'`. Nothing else changes in a usual setup: WyW still finds the processors through the package metadata of `dx-styles`. pnpm with `hoist=false` and Yarn Plug'n'Play workspaces need one line of configuration, described in the WyW integration guide.

Also moved:

- `dx-styles/preeval-runtime` is now `@dx-styles/wyw/preeval-runtime`.
- The `DxStylesProcessorOptions` type is now exported by `@dx-styles/wyw` instead of `dx-styles`.
