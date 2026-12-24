// Markdown and code highlighting for the blog, the docs and the samples of the
// landing page. Colours come from the CSS variables of src/theme/tokens.ts.
import { Marked } from "marked";
import { bundledLanguages, createCssVariablesTheme, createHighlighter } from "shiki";

const THEME = createCssVariablesTheme({
  name: "css-variables",
  variablePrefix: "--site-code-",
  variableDefaults: {},
  fontStyle: true,
});

const LANGUAGES = ["ts", "tsx", "js", "jsx", "json", "css", "html", "vue", "svelte", "sh", "diff"];

const highlighter = await createHighlighter({ themes: [THEME], langs: LANGUAGES });

const loadLanguage = async (language) => {
  if (!(language in bundledLanguages)) {
    return "text";
  }
  if (!highlighter.getLoadedLanguages().includes(language)) {
    await highlighter.loadLanguage(language);
  }
  return language;
};

/** The inner HTML of `<code>`, for a language of the list above. */
export const highlight = (source, language) =>
  highlighter
    .codeToHtml(source, {
      lang: language,
      theme: "css-variables",
      structure: "inline",
    })
    .replaceAll("<br>", "\n");

export const escapeHtml = (value) =>
  String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");

/** The anchor that GitHub gives a heading, so that one link works in both places. */
export const slugify = (text) =>
  text
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}\p{Pc}\- ]/gu, "")
    .replaceAll(" ", "-");

// The charts in the posts were drawn for a dark page. Their neutral colours
// become the ones of the site, which follow the reader's theme.
const CHART_COLORS = {
  "#cdd3e6": "var(--site-color-text)",
  "#9aa3c0": "var(--site-color-muted)",
  "#5a627a": "var(--site-color-muted)",
  "#1c2233": "var(--site-color-rule)",
  "#2a3350": "var(--site-color-rule)",
  "#080a12": "var(--site-color-paper)",
};

const recolorCharts = (html) =>
  html.replace(/<figure class="chart">[\s\S]*?<\/figure>/g, (figure) =>
    figure.replace(/(fill|stroke)="(#[0-9a-f]{6})"/g, (attribute, name, color) =>
      color in CHART_COLORS ? `${name}="${CHART_COLORS[color]}"` : attribute,
    ),
  );

const textOf = (tokens) =>
  tokens
    .map((token) => (token.tokens ? textOf(token.tokens) : (token.text ?? token.raw ?? "")))
    .join("")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&quot;", '"')
    .replaceAll("&#39;", "'")
    .replaceAll("&amp;", "&");

/**
 * Renders a document without its `#` heading.
 *
 * @param {string} source
 * @param {{ resolveLink?: (href: string) => string }} [options]
 */
export async function renderMarkdown(source, { resolveLink = (href) => href } = {}) {
  const headings = [];
  const used = new Map();
  let title;

  const anchorOf = (text) => {
    const slug = slugify(text);
    const count = used.get(slug) ?? 0;
    used.set(slug, count + 1);
    return count === 0 ? slug : `${slug}-${count}`;
  };

  const marked = new Marked({
    async: true,
    walkTokens: async (token) => {
      if (token.type === "code") {
        const language = await loadLanguage((token.lang ?? "").trim().split(/\s+/)[0] || "text");
        token.type = "html";
        token.block = true;
        token.text = `<div class="code"><pre tabindex="0"><code>${highlight(token.text, language)}</code></pre></div>\n`;
      } else if (token.type === "link") {
        token.href = resolveLink(token.href);
      }
    },
    renderer: {
      heading({ tokens, depth }) {
        const text = textOf(tokens);
        const id = anchorOf(text);
        if (depth === 1 && title === undefined) {
          title = text;
          return "";
        }
        headings.push({ depth, id, text });
        return `<h${depth} id="${id}"><a class="anchor" href="#${id}">${this.parser.parseInline(tokens)}</a></h${depth}>\n`;
      },
    },
  });

  const html = await marked.parse(source);
  return {
    html: recolorCharts(html)
      .replaceAll("<table>", '<div class="table"><table>')
      .replaceAll("</table>", "</table></div>"),
    headings,
    title,
  };
}
