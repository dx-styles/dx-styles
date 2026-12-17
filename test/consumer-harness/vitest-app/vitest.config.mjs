import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "jsdom",
    include: ["*.test.js"],
    // Vitest externalizes `node_modules`, and Node cannot import the library's
    // per-module `.css` files: inline the library, as `ssr.noExternal` does.
    server: { deps: { inline: ["acme"] } },
  },
});
