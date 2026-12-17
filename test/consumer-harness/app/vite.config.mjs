import wyw from "@wyw-in-js/vite";
import { defineConfig } from "vite";

// An application build: WyW compiles the application's own styles, and the
// library's per-module CSS comes in through its built modules.
export default defineConfig({
  plugins: [wyw({ displayName: true })],
  build: {
    emptyOutDir: true,
    minify: false,
    outDir: "dist",
    rollupOptions: {
      input: "src/main.ts",
      output: { entryFileNames: "[name].js" },
      preserveEntrySignatures: "strict",
    },
  },
});
