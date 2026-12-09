---
"dx-styles": patch
---

Stop installing `@wyw-in-js/transform` with dx-styles. No published file of the package imports it: the build runs the copy that your WyW integration (`@wyw-in-js/vite`, `@wyw-in-js/nextjs` and the like) installs. As a dependency of dx-styles it added about 40 packages, some of them under licenses other than MIT, to the production dependencies of every project that depends on dx-styles. Keep the integration at 2.7.2 or newer, as before.
