import { readFile } from "node:fs/promises";
import { resolve } from "node:path";

import react from "@vitejs/plugin-react";
import wyw from "@wyw-in-js/vite";
import { defineConfig, type Plugin } from "vite";

import packageJson from "../../package.json" with { type: "json" };
import type { render } from "./src/entry-prerender";

const workspaceRoot = resolve(__dirname, "..", "..");

// The build writes every page into dist/ with scripts/build-pages.js. The dev
// server renders the same pages on request.
const pages = (): Plugin => ({
  name: "dx-site-pages",
  apply: "serve",
  configureServer(server) {
    server.middlewares.use((req, res, next) => {
      void (async () => {
        const { pathname } = new URL(req.url ?? "/", "http://localhost");
        const isPage = /^\/(?:(?:blog|docs)(?:\/[^/.]+)?\/?)?$/.test(pathname);
        if (!isPage || (req.method !== "GET" && req.method !== "HEAD")) {
          next();
          return;
        }
        const { loadPages, renderPage } = await import("./scripts/pages.js");
        const all = await loadPages({ includeDrafts: process.env.BLOG_DRAFTS === "1" });
        const page = all.find(
          ({ path }) => path === (pathname.endsWith("/") ? pathname : `${pathname}/`),
        );
        if (page === undefined) {
          next();
          return;
        }
        const entry = (await server.ssrLoadModule("/src/entry-prerender.tsx")) as {
          render: typeof render;
        };
        // The render above has already extracted the CSS of an edited file, so the
        // plugin sees no change when the browser asks for that file, and the old
        // CSS would stay. Every page load reads the CSS again.
        const { moduleGraph } = server.environments.client;
        for (const module of moduleGraph.idToModuleMap.values()) {
          if (module.id?.endsWith(".wyw-in-js.css")) {
            moduleGraph.invalidateModule(module);
          }
        }
        const template = await readFile(resolve(__dirname, "index.html"), "utf8");
        const html = await server.transformIndexHtml(
          page.path,
          renderPage(page, template, entry.render),
        );
        res.setHeader("Content-Type", "text/html; charset=utf-8");
        res.end(req.method === "HEAD" ? undefined : html);
      })().catch(next);
    });
  },
});

// Where the processors of the published package are, as its package.json says.
const processorByTag: Partial<Record<string, string>> = packageJson["wyw-in-js"].tags;

export default defineConfig({
  root: __dirname,
  plugins: [
    pages(),
    react(),
    wyw({
      displayName: true,
      prefixer: false,
      preserveCssPaths: true,
      processors: { dxStyles: { cascade: { layer: "site" } } },
      tagResolver: (source: string, tag: string): string | null => {
        const processor = source === "dx-styles" ? processorByTag[tag] : undefined;
        return processor === undefined
          ? null
          : resolve(workspaceRoot, processor.replace(/\.manifest\.json$/, ".js"));
      },
    }),
  ],
  resolve: {
    alias: [
      {
        find: /^dx-styles\/preeval-runtime$/,
        replacement: resolve(workspaceRoot, "preeval-runtime.ts"),
      },
      {
        find: /^dx-styles$/,
        replacement: resolve(workspaceRoot, "src/index.ts"),
      },
      {
        find: /^dx-styles\/runtime$/,
        replacement: resolve(workspaceRoot, "src/runtime/index.ts"),
      },
    ],
  },
  build: {
    // Browsers that know light-dark(). For older ones the build would rewrite it.
    cssTarget: ["chrome123", "edge123", "firefox120", "safari17.5"],
  },
});
