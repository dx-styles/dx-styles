import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { playwright } from "@vitest/browser-playwright";
import wyw from "@wyw-in-js/vite";
import type { BrowserCommand } from "vitest/node";
import { defineConfig } from "vitest/config";

const root = fileURLToPath(new URL(".", import.meta.url));

/** The engine of the running instance and the version of its build, as Playwright reports it. */
const engineVersion: BrowserCommand<[]> = (context) => {
  const version = context.context.browser()?.version();
  if (!version) {
    throw new Error("Playwright reports no browser version");
  }
  return `${context.project.config.browser.name} ${version}`;
};

/** Emulates `prefers-reduced-motion` on the test page; `null` turns the emulation off. */
const emulateReducedMotion: BrowserCommand<[reducedMotion: "reduce" | null]> = async (
  context,
  reducedMotion,
) => {
  await context.page.emulateMedia({ reducedMotion });
};

// The Geist latin font of the installed `next`, which the @font-face cases embed. The cases were
// judged with this exact file, so the command refuses any other.
const fontPath = "node_modules/next/dist/next-devtools/server/font/geist-latin.woff2";
const fontSha1 = "cfc70f823b7c67bb54a210879c3071637f4b8f04";

/** The font file as base64, after checking its sha1. */
const fontBase64: BrowserCommand<[]> = () => {
  let bytes: Buffer;
  try {
    bytes = readFileSync(resolve(root, fontPath));
  } catch {
    throw new Error(`Font file not found: ${fontPath}`);
  }
  const sha1 = createHash("sha1").update(bytes).digest("hex");
  if (sha1 !== fontSha1) {
    throw new Error(`Font file ${fontPath} has sha1 ${sha1} instead of ${fontSha1}`);
  }
  return bytes.toString("base64");
};

/**
 * Answers the page's requests for these addresses, of any origin, with CSS and without CORS
 * headers; `null` answers 404. The routes last until the page of the test file closes.
 */
const serveStylesheets: BrowserCommand<[stylesheets: Readonly<Record<string, string | null>>]> = async (
  context,
  stylesheets,
) => {
  for (const [url, css] of Object.entries(stylesheets)) {
    await context.page.route(url, (route) =>
      css === null
        ? route.fulfill({ status: 404 })
        : route.fulfill({ body: css, contentType: "text/css" }),
    );
  }
};

const processorByTag: Record<string, string> = {
  css: "css",
  recipe: "recipe",
  slotRecipe: "slotRecipe",
  createTheme: "createTheme",
  createTokenContract: "createTokenContract",
  createVar: "createVar",
  defineParts: "defineParts",
  extendParts: "extendParts",
};

// The browser suite. Chromium, Firefox and WebKit run in CI; locally run one engine with
// `bun run test:browser --project chromium`.
export default defineConfig({
  root,
  plugins: [
    wyw({
      displayName: true,
      include: [
        /test\/fixtures\/browser\/.*\.ts$/,
        /apps\/site\/src\/theme\/contract\.ts$/,
      ],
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
      commands: { engineVersion, emulateReducedMotion, fontBase64, serveStylesheets },
      instances: [
        { browser: "chromium" },
        { browser: "firefox" },
        { browser: "webkit" },
      ],
    },
  },
});
