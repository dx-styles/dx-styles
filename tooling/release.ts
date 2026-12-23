import { spawnSync } from "node:child_process";
import { appendFileSync } from "node:fs";

/**
 * Publishes a release of the 1.x line: `bun run release`, which the release
 * workflow runs through changesets/action.
 *
 * While the npm dist-tag `latest` names a 1.x version, 1.x releases move it. Once
 * it names a 2.x version, they go under `latest-1`, so that a 1.x patch never
 * moves `latest` back. The choice is made at the moment of the release, from what
 * the registry says then.
 *
 * changesets/action finds out from the `New tag:` line of the output whether
 * something was published, so `changeset publish` writes to the stdout of this
 * script, and its exit code is the script's.
 */

/** The dist-tags of the 1.x line. npm refuses `v1`, which is a version range. */
export type DistTag = "latest" | "latest-1";

/** Starts the commands of the release. */
export interface Runner {
  /** Returns what the command wrote to stdout; throws when it fails. */
  read(command: string, args: readonly string[]): string;
  /** Runs the command with the stdout and stderr of this process and returns its exit code. */
  run(command: string, args: readonly string[]): number;
}

/** Chooses the dist-tag of a 1.x release from the version that `latest` names. */
export function chooseDistTag(latest: string): DistTag {
  const version = latest.trim();
  const major = /^(\d+)\.\d+\.\d+(?:-[\w.-]+)?$/u.exec(version)?.[1];

  switch (major) {
    case "1":
      return "latest";
    case "2":
      return "latest-1";
    case undefined:
      throw new Error(
        `dx-styles release: cannot read the version that the npm dist-tag "latest" names, npm answered "${version}". Nothing was published. Run the release again when "npm view dx-styles dist-tags.latest" gives a version.`,
      );
    default:
      throw new Error(
        `dx-styles release: the npm dist-tag "latest" names ${version}, and this script has a dist-tag for 1.x releases only next to 1.x and 2.x. Nothing was published. Add the dist-tag for this case to chooseDistTag() in tooling/release.ts.`,
      );
  }
}

/**
 * Runs `changeset publish` with the chosen dist-tag and returns its exit code.
 * `report` gets to know, before anything is published, whether that tag is `latest`.
 */
export function release(runner: Runner, report: (isLatest: boolean) => void): number {
  const tag = chooseDistTag(runner.read("npm", ["view", "dx-styles", "dist-tags.latest"]));
  report(tag === "latest");

  // `changeset publish` without a tag publishes under `latest`.
  return runner.run("bunx", ["changeset", "publish", ...(tag === "latest" ? [] : ["--tag", tag])]);
}

const processRunner: Runner = {
  read(command, args) {
    const { error, status, stdout } = spawnSync(command, args, {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "inherit"],
    });
    if (error !== undefined || status !== 0) {
      throw new Error(
        `dx-styles release: "${[command, ...args].join(" ")}" failed. Nothing was published. Run the release again when it gives a version.`,
        { cause: error },
      );
    }

    return stdout;
  },
  run(command, args) {
    const { error, status } = spawnSync(command, args, { stdio: "inherit" });
    if (error !== undefined) {
      throw error;
    }

    // A command that a signal ended has no exit code.
    return status ?? 1;
  },
};

/**
 * Sets the output `isLatest` of the workflow step that runs this script; the
 * step that creates the GitHub release reads it.
 */
function reportToWorkflow(isLatest: boolean): void {
  const { GITHUB_OUTPUT } = process.env;

  if (GITHUB_OUTPUT !== undefined && GITHUB_OUTPUT !== "") {
    appendFileSync(GITHUB_OUTPUT, `isLatest=${isLatest}\n`);
  }
}

if (import.meta.main) {
  try {
    process.exitCode = release(processRunner, reportToWorkflow);
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  }
}
