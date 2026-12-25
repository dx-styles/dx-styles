import { randomUUID } from "node:crypto";

import { defineConfig } from "vitest/config";

// The host rows: applications of real hosts built from test/hosts/apps with the kits of this
// checkout, served and read with Playwright from Node. Each engine is a project; locally run
// one with `bun run test:hosts --project chromium`. The engines read the same builds: `hostRun` names
// the run that an application was built in, see `buildHost()`.
const engines = ["chromium", "firefox", "webkit"] as const;
const hostRun = randomUUID();

export default defineConfig({
  test: {
    environment: "node",
    include: ["test/hosts/**/*.test.ts"],
    exclude: ["test/hosts/node_modules/**", "test/hosts/.tmp/**", "test/hosts/apps/**"],
    testTimeout: 300_000,
    hookTimeout: 900_000,
    fileParallelism: false,
    projects: engines.map((engine) => ({
      extends: true,
      test: { name: engine, provide: { hostEngine: engine, hostRun } },
    })),
  },
});
