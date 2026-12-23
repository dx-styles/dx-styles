import { sveltekit } from "@sveltejs/kit/vite";
import wyw from "@wyw-in-js/vite";
import { dxStylesProcessors } from "dx-styles";
import { defineConfig } from "vite";

/** The test builds the application with `--mode` too, for the stylesheets that SvelteKit inlines. */
const inlineStyleThresholds: Readonly<Record<string, number>> = {
  "inline-all": Infinity,
  "inline-small": 500,
};

export default defineConfig(({ mode }) => ({
  plugins: [
    // For the application's own style modules. The kits come with their CSS, and WyW leaves the
    // modules of packages as they are.
    wyw({
      displayName: true,
      prefixer: false,
      processors: dxStylesProcessors({ cascade: { layer: "app" } }),
    }),
    sveltekit({ inlineStyleThreshold: inlineStyleThresholds[mode] ?? 0 }),
  ],
}));
