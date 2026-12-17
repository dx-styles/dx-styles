import wyw from "@wyw-in-js/vite";
import { defineConfig } from "vite";

// Vite library mode as a UI kit ships: one ES module per source module, a CSS
// file next to each module that has styles, and WyW's metadata files, which the
// package's `files` keeps out of the tarball.
export default defineConfig({
  plugins: [
    wyw({
      displayName: true,
      outputMetadata: true,
      preserveCssPaths: true,
    }),
  ],
  build: {
    cssCodeSplit: true,
    emptyOutDir: false,
    lib: {
      entry: { button: "src/button.ts", index: "src/index.ts" },
      formats: ["es"],
    },
    minify: false,
    outDir: "dist",
    rollupOptions: {
      external: [/^dx-styles(\/|$)/u, /^react(\/|$)/u],
      output: {
        entryFileNames: "[name].js",
        preserveModules: true,
        preserveModulesRoot: "src",
      },
    },
  },
});
