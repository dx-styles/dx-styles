import { readFileSync } from "node:fs";
import { join } from "node:path";

import { projectRoot } from "./wyw-transform";

/**
 * A code block of a guide, so that a test runs what readers copy: the first block of the language in the
 * section under the heading, or on the page.
 */
export function readGuide(
  page: string,
  heading?: string,
  language = "ts",
): string {
  const guide = readFileSync(join(projectRoot, "docs", page), "utf8");
  const section =
    heading === undefined
      ? guide
      : (guide.split(`\n${heading}\n`)[1]?.split("\n## ")[0] ?? "");
  const code = new RegExp(`\`\`\`${language}\\n(?<code>[^]*?)\`\`\``, "u").exec(
    section,
  )?.groups?.code;

  if (code === undefined) {
    throw new Error(
      `docs/${page} has no block of ${language} under ${heading ?? "its title"}.`,
    );
  }

  return code;
}
