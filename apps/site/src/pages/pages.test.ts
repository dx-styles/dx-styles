import { describe, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { readdir, readFile } from "node:fs/promises";
import { join, resolve } from "node:path";

import { DOC_GROUPS, DOCS_WITHOUT_PAGE } from "../../scripts/docs-lib.js";
import { loadPages, renderPage } from "../../scripts/pages.js";
import { render } from "../entry-prerender";

const site = resolve(import.meta.dir, "../..");
const repo = resolve(site, "../..");

// Files that the build writes next to the pages.
const GENERATED = new Set([
  "/llms.txt",
  "/llms-full.txt",
  "/rss.xml",
  "/sitemap.xml",
  ...DOC_GROUPS.flatMap(({ docs }) => docs.map(([slug]) => `/llms/${slug}.md`)),
]);

const pages = await loadPages();
const template = await readFile(join(site, "index.html"), "utf8");
const htmlByPath = new Map(pages.map((page) => [page.path, renderPage(page, template, render)]));

const attributes = (html: string, name: string): string[] =>
  [...html.matchAll(new RegExp(` ${name}="([^"]*)"`, "g"))].map(([, value]) =>
    value.replaceAll("&amp;", "&"),
  );

describe("the pages of the site", () => {
  test("every guide of the repository has a page, or is listed as one without", async () => {
    const files = await readdir(join(repo, "docs"), { recursive: true });
    const guides = files
      .filter((file) => file.endsWith(".md") && !file.startsWith("adr/"))
      .map((file) => `docs/${file}`);
    const listed = DOC_GROUPS.flatMap(({ docs }) => docs.map(([, path]) => path)).filter((path) =>
      path.startsWith("docs/"),
    );
    expect([...listed, ...DOCS_WITHOUT_PAGE].sort()).toEqual(guides.sort());
  });

  test("every page has one h1 and no repeated id", () => {
    const problems = [...htmlByPath].flatMap(([path, html]) => {
      const ids = attributes(html, "id");
      return [
        ...(html.match(/<h1[ >]/g)?.length === 1 ? [] : [`${path}: h1`]),
        ...ids.filter((id, index) => ids.indexOf(id) !== index).map((id) => `${path}: #${id}`),
      ];
    });
    expect(problems).toEqual([]);
  });

  test("every link within the site has a target", () => {
    const broken = [...htmlByPath].flatMap(([from, html]) =>
      attributes(html.slice(html.indexOf("<body")), "href").flatMap((href) => {
        const url = new URL(href, `https://dx-styles.dev${from}`);
        if (url.origin !== "https://dx-styles.dev") {
          return [];
        }
        const target = htmlByPath.get(url.pathname);
        const found =
          target === undefined
            ? GENERATED.has(url.pathname) || existsSync(join(site, "public", url.pathname))
            : url.hash === "" ||
              attributes(target, "id").includes(decodeURIComponent(url.hash.slice(1)));
        return found ? [] : [`${from} -> ${href}`];
      }),
    );
    expect(broken).toEqual([]);
  });
});
