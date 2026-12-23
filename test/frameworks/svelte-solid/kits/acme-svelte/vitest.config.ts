import { svelte } from "@sveltejs/vite-plugin-svelte";
import { playwright } from "@vitest/browser-playwright";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [svelte()],
  resolve: {
    // The specs run without WyW, over the test support of dx-styles. A string `dx-styles` would also match
    // `dx-styles/test-support`.
    alias: [{ find: /^dx-styles$/, replacement: "dx-styles/test-support" }],
    // Svelte's own condition for its client: the default one renders on the server.
    conditions: ["browser"],
  },
  test: {
    include: ["test/*.spec.ts"],
    projects: [
      { extends: true, test: { name: "jsdom", environment: "jsdom" } },
      {
        extends: true,
        test: {
          name: "browser",
          browser: {
            enabled: true,
            headless: true,
            instances: [{ browser: "chromium" }],
            provider: playwright(),
            screenshotFailures: false,
          },
        },
      },
    ],
  },
});
