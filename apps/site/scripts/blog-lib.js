// Loads the posts of content/blog and writes rss.xml. Drafts (frontmatter
// `draft: true`) are left out unless the caller asks for them.
import { readdir, readFile } from "node:fs/promises";

import { escapeHtml, renderMarkdown } from "./markdown.js";

export const SITE_ORIGIN = "https://dx-styles.dev";
const CONTENT_DIR = new URL("../content/blog/", import.meta.url);

function parseFrontmatter(source, file) {
  const match = source.match(/^---\n([\s\S]*?)\n---\n?/);
  if (!match) {
    throw new Error(`${file}: missing frontmatter`);
  }
  const meta = {};
  for (const line of match[1].split("\n")) {
    if (!line.trim()) {
      continue;
    }
    const kv = line.match(/^([a-zA-Z]+):\s*(.*)$/);
    if (!kv) {
      throw new Error(`${file}: unrecognized frontmatter line: ${line}`);
    }
    meta[kv[1]] = kv[2].trim().replace(/^["']|["']$/g, "");
  }
  for (const key of ["title", "description", "date"]) {
    if (!meta[key]) {
      throw new Error(`${file}: frontmatter is missing "${key}"`);
    }
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(meta.date)) {
    throw new Error(`${file}: date must be YYYY-MM-DD, got "${meta.date}"`);
  }
  return { ...meta, draft: meta.draft === "true", body: source.slice(match[0].length) };
}

export async function loadPosts({ includeDrafts = false } = {}) {
  const files = (await readdir(CONTENT_DIR)).filter((file) => file.endsWith(".md")).sort();
  const posts = [];
  for (const file of files) {
    const source = await readFile(new URL(file, CONTENT_DIR), "utf8");
    const post = parseFrontmatter(source, file);
    post.slug = post.slug ?? file.replace(/^\d{4}-\d{2}-\d{2}-/, "").replace(/\.md$/, "");
    if (post.draft && !includeDrafts) {
      continue;
    }
    posts.push({ ...post, html: (await renderMarkdown(post.body)).html });
  }
  posts.sort((a, b) => (a.date < b.date ? 1 : -1));
  return posts;
}

export function renderRss(posts) {
  const items = posts
    .map(
      (post) => `    <item>
      <title>${escapeHtml(post.title)}</title>
      <link>${SITE_ORIGIN}/blog/${post.slug}/</link>
      <guid>${SITE_ORIGIN}/blog/${post.slug}/</guid>
      <pubDate>${new Date(`${post.date}T09:00:00Z`).toUTCString()}</pubDate>
      <description>${escapeHtml(post.description)}</description>
    </item>`,
    )
    .join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
  <channel>
    <title>dx-styles blog</title>
    <link>${SITE_ORIGIN}/blog/</link>
    <description>Compile-time CSS-in-TS, design systems, and zero-runtime styling.</description>
    <language>en</language>
${items}
  </channel>
</rss>
`;
}
