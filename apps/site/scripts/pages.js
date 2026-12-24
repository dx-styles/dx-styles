// Every page of the site: its address, its metadata and the data that
// src/entry-prerender.tsx renders. The build writes the pages into dist/, and
// the dev server renders them on request.
import { loadPosts, renderRss, SITE_ORIGIN } from "./blog-lib.js";
import { DOC_GROUPS, loadDocs } from "./docs-lib.js";
import { escapeHtml, highlight, slugify } from "./markdown.js";

const DEFAULT_DESCRIPTION =
  "dx-styles compiles typed style objects, recipes and themes into plain CSS files at build time. Cascade layers, public parts and typed contracts for design systems, by the maintainer of Linaria.";

export async function loadPages({ includeDrafts = false } = {}) {
  const [posts, docs] = await Promise.all([loadPosts({ includeDrafts }), loadDocs()]);
  const summaries = posts.map(({ slug, title, description, date }) => ({
    slug,
    title,
    description,
    date,
  }));
  const groups = DOC_GROUPS.map(({ title }) => ({
    id: slugify(title),
    title,
    docs: docs
      .filter((doc) => doc.group === title)
      .map(({ slug, title: name, description }) => ({ slug, title: name, description })),
  }));
  const neighbour = (list, index) =>
    list[index] && { slug: list[index].slug, title: list[index].title };

  return [
    {
      path: "/",
      title: "dx-styles — Zero-runtime CSS-in-TS for design systems",
      description: DEFAULT_DESCRIPTION,
      view: { kind: "landing", posts: summaries.slice(0, 3) },
    },
    {
      path: "/docs/",
      title: "Docs — dx-styles",
      description: "Guides to dx-styles: styles, recipes, themes, cascade layers and migration.",
      view: { kind: "docs-index", groups },
    },
    ...docs.map((doc, index) => ({
      path: `/docs/${doc.slug}/`,
      title: `${doc.title} — dx-styles docs`,
      description: doc.description,
      ogType: "article",
      view: {
        kind: "doc",
        groups,
        doc,
        previous: neighbour(docs, index - 1),
        next: neighbour(docs, index + 1),
      },
    })),
    {
      path: "/blog/",
      title: "Blog — dx-styles",
      description: "Compile-time CSS-in-TS, design systems, and zero-runtime styling.",
      view: { kind: "blog-index", posts: summaries },
    },
    ...posts.map((post, index) => ({
      path: `/blog/${post.slug}/`,
      title: `${post.title} — dx-styles blog`,
      description: post.description,
      ogType: "article",
      view: {
        kind: "post",
        post,
        newer: neighbour(posts, index - 1),
        older: neighbour(posts, index + 1),
      },
    })),
  ];
}

const renderHead = ({ path, title, description, ogType = "website" }) => {
  const url = `${SITE_ORIGIN}${path}`;
  const [safeTitle, safeDescription] = [escapeHtml(title), escapeHtml(description)];
  return [
    `<title>${safeTitle}</title>`,
    `<meta name="description" content="${safeDescription}" />`,
    `<link rel="canonical" href="${url}" />`,
    `<meta property="og:type" content="${ogType}" />`,
    `<meta property="og:url" content="${url}" />`,
    `<meta property="og:site_name" content="dx-styles" />`,
    `<meta property="og:title" content="${safeTitle}" />`,
    `<meta property="og:description" content="${safeDescription}" />`,
    `<meta property="og:image" content="${SITE_ORIGIN}/og-image.png" />`,
    `<meta property="og:image:width" content="1200" />`,
    `<meta property="og:image:height" content="630" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
  ].join("\n    ");
};

const fill = (template, marker, content) => {
  if (!template.includes(marker)) {
    throw new Error(`pages: ${marker} not found in index.html`);
  }
  return template.replace(marker, () => content);
};

/** `render` is the export of src/entry-prerender.tsx, `template` the built index.html. */
export const renderPage = (page, template, render) =>
  fill(
    fill(template, "<!--head-->", renderHead(page)),
    "<!--page-->",
    render(page.view, highlight),
  );

export { renderRss };

export const renderSitemap = (pages) => `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${pages.map(({ path }) => `  <url>\n    <loc>${SITE_ORIGIN}${path}</loc>\n  </url>`).join("\n")}
</urlset>
`;
