---
"dx-styles": patch
---

Document build settings and limits that 1.7 users can hit. Builds that target browsers without `:dir()` (Vite 8's default build, Next.js with Turbopack, Rsbuild, Parcel with some browserslists) rewrite `$rtl`'s selector into `:lang()`, so it follows the page's language instead of its direction: the RTL guide now gives the setting that keeps `:dir()` for each tool, and how to write right-to-left values in rules inside `:global()`, where `$rtl` does not work. The WyW integration guide now explains how to salt the hashed names of a library so that two libraries with the same file layout do not share names, where the application's layer statement goes, and how two libraries in a chain are ordered. The keyframes guide now says where an inline `@keyframes` block works. No code or output changes.
