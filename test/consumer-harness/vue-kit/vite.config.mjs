import vue from "@vitejs/plugin-vue";
import wyw from "@wyw-in-js/vite";
import { defineConfig } from "vite";

// Vite library mode of a kit of Vue single-file components.
export default defineConfig({
  plugins: [vue(), wyw({ displayName: true })],
  build: {
    lib: { entry: "src/index.ts", formats: ["es"] },
    minify: false,
    outDir: "dist",
    rollupOptions: {
      external: [/^dx-styles(\/|$)/u, /^vue(\/|$)/u],
      output: { entryFileNames: "[name].js", preserveModules: true, preserveModulesRoot: "src" },
    },
  },
});
