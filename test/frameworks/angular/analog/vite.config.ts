import analog from "@analogjs/platform";
import angular from "@analogjs/vite-plugin-angular";
import nitro from "@analogjs/vite-plugin-nitro";
import wyw from "@wyw-in-js/vite";
import { dxStylesProcessors } from "dx-styles";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [
    analog({ prerender: { routes: ["/"] } }),
    angular(),
    nitro(),
    // Its place in the list does not matter: it runs after Angular's compiler in any.
    wyw({
      displayName: true,
      prefixer: false,
      processors: dxStylesProcessors({ cascade: { layer: "app" } }),
    }),
  ],
  resolve: { mainFields: ["module"] },
});
