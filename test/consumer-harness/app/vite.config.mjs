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
      // `contracts.js` is the module that the test runners load without the plugin.
      input: ["src/main.ts", "src/contracts.js"],
      output: { entryFileNames: "[name].js" },
      preserveEntrySignatures: "strict",
    },
  },
});
