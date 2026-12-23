import { defineConfig } from "vitest/config";

// Cases that run a set of jsdom versions side by side in Node. Each case makes its own window, so
// the environment has no DOM of its own.
export default defineConfig({
  test: {
    environment: "node",
    include: ["test/jsdom/**/*.test.ts"],
  },
});
