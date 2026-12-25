---
"dx-styles": major
---

pr: 75

**Breaking:** the hashed names of classes, `createVar()` properties and keyframes differ from 1.x, with or without `cascade`. The hash now takes in the package name and the path of the module in the package, so two libraries with the same file layout share no name. The properties of token contracts keep their names.

- Update the snapshots and the CSS that hold a hashed name. Some of the classes that start with `dxs_`, `dxt_` or `dxk_`, which the calls make without the build plugin, change too: they no longer depend on the locale of the process.
- To keep the names of 1.x, set WyW's `classNameSlug` to `"[title]_[hash]"` in a build with `displayName: true`, or to `"[hash]"` in one without it. A build that already sets `classNameSlug` keeps its names.
- A library whose versions may share a page puts its package name and major version into `classNameSlug`, for example `"acme-2_[title]_[hash]"`.
- Atoms of the atomic output keep their names, unless they use such a name or hold a side of `$rtl`. So do the names of a module that belongs to no package.
