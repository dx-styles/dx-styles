import { defineConfig } from "vitest/config";

// The framework fixtures: small libraries built with this checkout's dx-styles, and applications
// that a framework's own compiler builds over them, read with Playwright's Chromium from Node.
export default defineConfig({
  test: {
    environment: "node",
    include: ["test/frameworks/*/*.test.ts"],
    testTimeout: 120_000,
    hookTimeout: 300_000,
    fileParallelism: false,
    // One second by default, which a client navigation in a development server can take on a slow machine.
    expect: { poll: { timeout: 10_000 } },
  },
});
