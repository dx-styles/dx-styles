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
      entry: { button: "src/button.ts", index: "src/index.ts", theme: "src/theme.ts" },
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
        // Vite writes a top-level `const` as `var` by default, and WyW's `static`
        // strategy reads the exported constants of a library only.
        topLevelVar: false,
      },
    },
  },
});
