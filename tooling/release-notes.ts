import { readFileSync } from "node:fs";

/**
 * Prints the CHANGELOG entry of the version in `package.json`: the text of the
 * GitHub release that the release workflow creates.
 */

/** The entry of a version in the changelog that changesets writes, without its heading. */
export function releaseNotes(changelog: string, version: string): string {
  const lines = changelog.split("\n");
  const start = lines.indexOf(`## ${version}`) + 1;
  // The lines of an entry that could look like a heading are indented.
  const end = lines.findIndex((line, index) => index >= start && line.startsWith("## "));
  const entry =
    start === 0
      ? ""
      : lines
          .slice(start, end === -1 ? undefined : end)
          .join("\n")
          .trim();

  if (entry === "") {
    throw new Error(`dx-styles release: CHANGELOG.md has no entry for ${version}.`);
  }

  return `${entry}\n`;
}

if (import.meta.main) {
  const { version } = JSON.parse(readFileSync("package.json", "utf8")) as {
    readonly version: string;
  };
  process.stdout.write(releaseNotes(readFileSync("CHANGELOG.md", "utf8"), version));
}
