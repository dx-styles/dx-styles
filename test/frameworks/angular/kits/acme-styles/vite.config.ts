import wyw from "@wyw-in-js/vite";
import { defineConfig } from "vite";

import { wywOptions } from "./wyw.options.ts";

// One stylesheet, `dist/acme.css`, that an application lists in `angular.json`, and JavaScript that
// imports no CSS.
export default defineConfig({
  plugins: [wyw({ ...wywOptions, outputMetadata: true })],
  build: {
    cssCodeSplit: false,
    lib: {
      entry: "src/index.ts",
      formats: ["es"],
      fileName: "index",
      cssFileName: "acme",
    },
    minify: false,
    rolldownOptions: {
      external: [/^dx-styles/],
      // Vite writes top-level constants as `var`, which WyW does not read statically: a build on this
      // kit with `eval: { strategy: "static" }` needs `const`.
      output: { topLevelVar: false },
    },
  },
});
