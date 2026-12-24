// Writes every page, rss.xml and sitemap.xml into dist/. Runs after the client
// and SSR builds. Drafts are left out unless BLOG_DRAFTS=1.
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";

import { loadPosts } from "./blog-lib.js";
import { loadPages, renderPage, renderRss, renderSitemap } from "./pages.js";

const DIST_DIR = new URL("../dist/", import.meta.url);
const SSR_DIR = new URL("../dist-ssr/", import.meta.url);
const includeDrafts = process.env.BLOG_DRAFTS === "1";

const { render } = await import(new URL("entry-prerender.js", SSR_DIR).href);
const template = await readFile(new URL("index.html", DIST_DIR), "utf8");
const pages = await loadPages({ includeDrafts });

for (const page of pages) {
  const folder = new URL(`.${page.path}`, DIST_DIR);
  await mkdir(folder, { recursive: true });
  await writeFile(new URL("index.html", folder), renderPage(page, template, render));
}

await writeFile(new URL("rss.xml", DIST_DIR), renderRss(await loadPosts({ includeDrafts })));
await writeFile(new URL("sitemap.xml", DIST_DIR), renderSitemap(pages));
await rm(SSR_DIR, { recursive: true, force: true });

console.log(`pages: ${pages.length} written${includeDrafts ? " (drafts included)" : ""}`);
