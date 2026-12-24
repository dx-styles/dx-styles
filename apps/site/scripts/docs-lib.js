// The guides of docs/*.md, and the page of tooling/: which ones the site shows, in which order, and
// where the links between them go. The HTML pages and the llms files share this list.
import { readFile } from "node:fs/promises";

import { SITE_ORIGIN } from "./blog-lib.js";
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
        "using-a-library",
        "docs/using-a-library.md",
        "For applications: the @layer statement by framework, restyling components, tests",
      ],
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
    title: "Style a UI kit",
    docs: [
      [
        "ui-kit-public-names",
        "docs/ui-kit/public-names.md",
        "Which classes, states and variables to keep, and what the build may rename",
      ],
      [
        "ui-kit-one-layer",
        "docs/ui-kit/one-layer.md",
        "A cascade layer that lets a plain class override the kit",
      ],
      [
        "ui-kit-states",
        "docs/ui-kit/states.md",
        "Attributes that an application can select, instead of a prop for each class",
      ],
      [
        "ui-kit-variables",
        "docs/ui-kit/variables.md",
        "Set one value, and hover, pressed and disabled still look right",
      ],
      [
        "ui-kit-defaults",
        "docs/ui-kit/defaults.md",
        "A default for every token, so that a page without a theme looks right",
      ],
      [
        "ui-kit-themes",
        "docs/ui-kit/themes.md",
        "A dark section on a light page, and the popups that it opens",
      ],
      [
        "ui-kit-exported-names",
        "docs/ui-kit/exported-names.md",
        "Parts and variables that an application imports, so a rename is a type error",
      ],
      [
        "ui-kit-review-names",
        "docs/ui-kit/review-names.md",
        "A list in the repository that shows a renamed part in review",
      ],
    ],
  },
  {
    title: "Build a library",
    docs: [
      [
        "publishing-a-library",
        "docs/publishing-a-library.md",
        "For library authors: the build, package.json, fonts, and what to tell applications",
      ],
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
      ["explain", "tooling/README.md", "Tracing emitted classes back to their sources"],
    ],
  },
  {
    title: "Move to dx-styles",
    docs: [
      [
        "migration-from-1.x",
        "docs/migration/from-1.x.md",
        "What changes in dx-styles 2.0, and what to write",
      ],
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

// Files of docs/ that have no page: the index, which /docs/ replaces.
export const DOCS_WITHOUT_PAGE = ["docs/README.md"];

export const readSource = async (path) => readFile(new URL(path, REPO_ROOT), "utf8");

const urlBySource = new Map([
  ["docs/README.md", "/docs/"],
  ...DOC_GROUPS.flatMap(({ docs }) => docs.map(([slug, path]) => [path, `/docs/${slug}/`])),
]);

const resolveLink = (href, sourcePath, addressOf) => {
  if (/^[a-z][a-z+.-]*:/i.test(href) || href.startsWith("#")) {
    return href;
  }
  const url = new URL(href, `https://repo.invalid/${sourcePath}`);
  const path = url.pathname.slice(1);
  return `${addressOf(path) ?? `${REPO_URL}/blob/main/${path}`}${url.hash}`;
};

/** Where a link of a guide goes on the site: to a page, or to the file on GitHub. */
export const resolveDocLink = (href, sourcePath) =>
  resolveLink(href, sourcePath, (path) => urlBySource.get(path));

/**
 * The text of a file for the copies under /llms/, which all lie in one folder: its links lead to
 * the other copies, and the place for a live example is gone.
 */
export const toPlainCopy = (source, sourcePath) =>
  source
    .replace(/^<!--demo .*-->\n\n/gm, "")
    .split(/(^ *```[^]*?^ *```$|`[^`\n]+`)/m)
    .map((part, index) =>
      // The odd parts are code.
      index % 2 === 1
        ? part
        : part.replace(
            /\]\(([^)\s]+)\)/g,
            (_, href) =>
              `](${resolveLink(href, sourcePath, (path) =>
                urlBySource
                  .get(path)
                  ?.replace(/^\/docs\/(.*)\/$/, `${SITE_ORIGIN}/llms/$1.md`)
                  .replace(/^\/docs\/$/, `${SITE_ORIGIN}/llms.txt`),
              )})`,
          ),
    )
    .join("");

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
