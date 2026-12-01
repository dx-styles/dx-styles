---
"dx-styles": patch
---

Fix the published type declarations for projects that resolve modules with `node16` or `nodenext`. The relative imports in `dist/*.d.ts` had no file extension, which TypeScript cannot resolve in an ES module under those settings, so with `skipLibCheck` the exported types such as `StyleHandle`, `cx` and `createVar` became `any`. The imports now end in `.js`. Projects that use `moduleResolution: "bundler"` see no change.
