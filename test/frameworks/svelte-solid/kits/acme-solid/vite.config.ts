import solid from "@solidjs/vite-plugin";
import { defineConfig } from "vite";

// The compiled build, for tools that do not know the `solid` condition. Its entry is the output of
// tsc and of WyW's CLI, so both builds have the same names and WyW runs once.
export default defineConfig({
  plugins: [solid()],
  build: {
    emptyOutDir: false,
    lib: {
      entry: "dist/source/index.js",
      formats: ["es"],
      fileName: "index",
      cssFileName: "index",
    },
    minify: false,
    rolldownOptions: {
      external: [/^solid-js/, /^@solidjs\/web/, /^dx-styles/, "@acme/styles"],
    },
  },
});
