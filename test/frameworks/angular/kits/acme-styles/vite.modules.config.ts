import wyw from "@wyw-in-js/vite";
import { defineConfig } from "vite";

import { wywOptions } from "./wyw.options.ts";

// One stylesheet per style module, for the `styleUrl` of an Angular component. The
// JavaScript of each module imports its stylesheet, for the hosts that bundle such imports.
export default defineConfig({
  plugins: [wyw(wywOptions)],
  build: {
    cssCodeSplit: true,
    lib: {
      entry: ["badge", "badge-vars", "button", "note", "tag", "tokens"].map(
        (name) => `src/${name}.styles.ts`,
      ),
      formats: ["es"],
    },
    minify: false,
    outDir: "dist/modules",
    rolldownOptions: {
      external: [/^dx-styles/],
      output: {
        assetFileNames: "[name][extname]",
        preserveModules: true,
        preserveModulesRoot: "src",
        topLevelVar: false,
      },
    },
  },
});
