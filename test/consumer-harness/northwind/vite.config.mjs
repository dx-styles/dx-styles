import wyw from "@wyw-in-js/vite";
import { defineConfig } from "vite";

// Vite library mode of a kit on `acme`, which reads the installed package.
export default defineConfig({
  plugins: [wyw({ displayName: true })],
  build: {
    lib: { entry: "src/index.ts", formats: ["es"] },
    minify: false,
    outDir: "dist",
    rollupOptions: {
      external: [/^acme(\/|$)/u, /^dx-styles(\/|$)/u],
      // As in the library: `eval.strategy: "static"` reads a `const` only.
      output: { entryFileNames: "[name].js", preserveModules: true, topLevelVar: false },
    },
  },
});
