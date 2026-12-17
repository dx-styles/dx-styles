import { defineConfig } from "vitest/config";

// The pipeline matrix and the harness applications: builds in Node, no browser.
export default defineConfig({
  test: {
    environment: "node",
    include: ["test/pipeline/**/*.test.ts"],
    globalSetup: ["test/pipeline/global-setup.ts"],
    testTimeout: 300_000,
    hookTimeout: 600_000,
    fileParallelism: false,
  },
});
