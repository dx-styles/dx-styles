import wyw from "@wyw-in-js/vite";
import { dxStylesProcessors } from "dx-styles";
import { defineConfig } from "vite";

// The Angular CLI runs no WyW, so the application's own styles are in a package of its workspace
// with a build of its own. `strategy: "static"` lets WyW read the kit's tokens, never run them.
export default defineConfig({
  plugins: [
    wyw({
      displayName: true,
      eval: { strategy: "static" },
      prefixer: false,
      processors: dxStylesProcessors({ cascade: { layer: "app-theme" } }),
    }),
  ],
  build: {
    cssCodeSplit: false,
    lib: {
      entry: "src/index.ts",
      formats: ["es"],
      fileName: "index",
      cssFileName: "theme",
    },
    minify: false,
    rolldownOptions: { external: [/^dx-styles/, "@acme/styles"] },
  },
});
