import wyw from "@wyw-in-js/vite";
import { dxStylesProcessors } from "dx-styles";
import { defineConfig } from "vite";

// A kit built on @acme/styles: its layer comes after its base's.
export default defineConfig({
  plugins: [
    wyw({
      displayName: true,
      prefixer: false,
      processors: dxStylesProcessors({
        cascade: { layer: "northwind", after: ["acme"] },
      }),
    }),
  ],
  build: {
    cssCodeSplit: false,
    lib: {
      entry: "src/index.ts",
      formats: ["es"],
      fileName: "index",
      cssFileName: "northwind",
    },
    minify: false,
    rolldownOptions: { external: [/^dx-styles/, "@acme/styles"] },
  },
});
