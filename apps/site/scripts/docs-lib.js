// The guides of docs/*.md: which ones the site shows, in which order, and where
// the links between them go. The HTML pages and the llms files share this list.
import { readFile } from "node:fs/promises";

import { renderMarkdown } from "./markdown.js";

const REPO_URL = "https://github.com/dx-styles/dx-styles";
const REPO_ROOT = new URL("../../../", import.meta.url);

// slug → [source path, one-line description]
export const DOC_GROUPS = [
  {
    title: "Start",
    docs: [
      ["getting-started", "docs/getting-started.md", "Install and bundler setup"],
      [
        "wyw-integration",
        "docs/wyw-integration.md",
        "Build options, cascade layers, and testing without the plugin",
      ],
    ],
  },
  {
    title: "Write styles",
    docs: [
      ["authoring", "docs/authoring.md", "css() style objects, nesting, composition, cx()"],
      ["recipes", "docs/recipes.md", "recipe(): variant-driven styling for one element"],
      ["slot-recipes", "docs/slot-recipes.md", "slotRecipe(): multipart components"],
      ["keyframes", "docs/keyframes.md", "keyframes(): animation names that styles share"],
      [
        "runtime-values",
        "docs/runtime-values.md",
        "assignVars(): dynamic values via CSS custom properties",
      ],
      ["rtl", "docs/rtl.md", "Compile-time RTL: logical properties and $rtl markers"],
    ],
  },
  {
    title: "Build a library",
    docs: [
      [
        "tokens-and-themes",
        "docs/tokens-and-themes.md",
        "createTokenContract(), createTheme() and createGlobalTheme()",
      ],
      [
        "parts",
        "docs/parts.md",
        "defineParts(), extendParts() and variantAttributes(): public classes, states and variants of a component",
      ],
      [
        "manifest",
        "docs/manifest.md",
        "collectStylingManifest(): one JSON file of what a library lets others style",
      ],
      [
        "diagnostics",
        "docs/diagnostics.md",
        "checkCascade(): a development check of the page's cascade layers",
      ],
    ],
  },
  {
    title: "Look at the output",
    docs: [
      [
        "atomic-output",
        "docs/atomic-output.md",
        "One shared class per declaration, and when to use it",
      ],
      ["explain", "docs/explain.md", "Tracing emitted classes back to their sources"],
    ],
  },
  {
    title: "Move to dx-styles",
    docs: [
      [
        "migration-from-styled-components",
        "docs/migration/from-styled-components.md",
        "Pattern map and incremental plan",
      ],
      [
        "migration-from-linaria",
        "docs/migration/from-linaria.md",
        "Same engine, file-by-file migration",
      ],
      [
        "migration-from-pigment-css",
        "docs/migration/from-pigment-css.md",
        "API mapping from Pigment CSS",
      ],
    ],
  },
];

// Files of docs/ that have no page: the index, which /docs/ replaces, and the
// maintainers' notes.
export const DOCS_WITHOUT_PAGE = ["docs/README.md", "docs/release-process.md"];

export const readSource = async (path) => readFile(new URL(path, REPO_ROOT), "utf8");

const urlBySource = new Map([
  ["docs/README.md", "/docs/"],
  ...DOC_GROUPS.flatMap(({ docs }) => docs.map(([slug, path]) => [path, `/docs/${slug}/`])),
]);

/** Where a link of a guide goes on the site: to a page, or to the file on GitHub. */
export const resolveDocLink = (href, sourcePath) => {
  if (/^[a-z][a-z+.-]*:/i.test(href) || href.startsWith("#")) {
    return href;
  }
  const url = new URL(href, `https://repo.invalid/${sourcePath}`);
  const path = url.pathname.slice(1);
  const page = urlBySource.get(path);
  return `${page ?? `${REPO_URL}/blob/main/${path}`}${url.hash}`;
};

export async function loadDocs() {
  const flat = DOC_GROUPS.flatMap(({ title: group, docs }) =>
    docs.map(([slug, path, description]) => ({ slug, path, description, group })),
  );
  return Promise.all(
    flat.map(async (doc) => {
      const { html, headings, title } = await renderMarkdown(await readSource(doc.path), {
        resolveLink: (href) => resolveDocLink(href, doc.path),
      });
      if (title === undefined) {
        throw new Error(`${doc.path}: a guide needs a "#" heading`);
      }
      return { ...doc, title, html, headings, editUrl: `${REPO_URL}/edit/main/${doc.path}` };
    }),
  );
}
