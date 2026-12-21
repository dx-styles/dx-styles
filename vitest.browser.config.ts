import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { playwright } from "@vitest/browser-playwright";
import wyw from "@wyw-in-js/vite";
import { defineConfig } from "vitest/config";

const root = fileURLToPath(new URL(".", import.meta.url));

const processorByTag: Record<string, string> = {
  css: "css",
  recipe: "recipe",
  slotRecipe: "slotRecipe",
  createTheme: "createTheme",
  createTokenContract: "createTokenContract",
  createVar: "createVar",
};

// The browser suite. Chromium, Firefox and WebKit run in CI; locally run one engine with
// `bun run test:browser --project chromium`.
export default defineConfig({
  root,
  plugins: [
    wyw({
      displayName: true,
      include: [/test\/fixtures\/browser\/.*\.ts$/],
      tagResolver: (source: string, tag: string): string | null => {
        const processor =
          source === "dx-styles" ? processorByTag[tag] : undefined;
        return processor
          ? resolve(root, "processors", `${processor}.js`)
          : null;
      },
    }),
  ],
  resolve: {
    alias: [
      { find: /^dx-styles$/, replacement: resolve(root, "src/index.ts") },
      {
        find: /^dx-styles\/preeval-runtime$/,
        replacement: resolve(root, "preeval-runtime.ts"),
      },
    ],
  },
  test: {
    include: ["test/browser/**/*.test.ts"],
    // Builds the CSS of the cascade cases in Node and provides it to the tests.
    globalSetup: ["test/browser/global-setup.ts"],
    hookTimeout: 600_000,
    // Off as a precaution: with Vitest's on-disk module cache, warm reruns of WyW-transformed
    // modules failed to import the plugin's CSS module in jsdom and happy-dom.
    fsModuleCache: false,
    browser: {
      enabled: true,
      headless: true,
      provider: playwright(),
      screenshotFailures: false,
      instances: [
        { browser: "chromium" },
        { browser: "firefox" },
        { browser: "webkit" },
      ],
    },
  },
});
