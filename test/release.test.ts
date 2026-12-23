import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { spawnSync } from "node:child_process";
import { chmodSync, existsSync, readFileSync, symlinkSync } from "node:fs";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";

import { chooseDistTag, release, type Runner } from "../tooling/release";
import { releaseNotes } from "../tooling/release-notes";
import { projectRoot } from "./wyw-transform";

/**
 * The release of the 1.x line, without a registry: no test starts npm,
 * changesets or `gh`. The tests that start a process give it a `PATH` where
 * these names are scripts of the test.
 */

describe("chooseDistTag", () => {
  it("publishes under latest while latest is 1.x", () => {
    expect(chooseDistTag("1.7.1")).toBe("latest");
    expect(chooseDistTag("1.10.0\n")).toBe("latest");
  });

  it("publishes under latest-1 once latest is 2.x", () => {
    expect(chooseDistTag("2.0.0")).toBe("latest-1");
    expect(chooseDistTag("2.0.0-next.3\n")).toBe("latest-1");
  });

  it("stops on an answer that is not a version", () => {
    for (const answer of ["", "\n", "undefined", "1", "1.7", "v1.7.1", "1.7.1\n2.0.0", "[]"]) {
      expect(() => chooseDistTag(answer), JSON.stringify(answer)).toThrow(
        'cannot read the version that the npm dist-tag "latest" names',
      );
    }
  });

  it("stops on a major version that it has no tag for", () => {
    for (const answer of ["0.9.0", "3.0.0", "10.0.0"]) {
      expect(() => chooseDistTag(answer), answer).toThrow(`"latest" names ${answer}`);
    }
  });
});

describe("release", () => {
  interface RecordedRun {
    readonly commands: readonly string[];
    readonly exitCode: number | undefined;
    readonly latest: readonly boolean[];
  }

  function record(answer: Error | string, exitCode = 0): RecordedRun {
    const commands: string[] = [];
    const latest: boolean[] = [];
    const runner: Runner = {
      read(command, args) {
        commands.push([command, ...args].join(" "));
        if (answer instanceof Error) {
          throw answer;
        }

        return answer;
      },
      run(command, args) {
        commands.push([command, ...args].join(" "));
        return exitCode;
      },
    };

    let result: number | undefined;
    try {
      result = release(runner, (isLatest) => latest.push(isLatest));
    } catch {
      result = undefined;
    }

    return { commands, exitCode: result, latest };
  }

  const view = "npm view dx-styles dist-tags.latest";

  it("runs changeset publish as it is while latest is 1.x", () => {
    expect(record("1.7.1\n")).toEqual({
      commands: [view, "bunx changeset publish"],
      exitCode: 0,
      latest: [true],
    });
  });

  it("runs changeset publish with the tag latest-1 once latest is 2.x", () => {
    expect(record("2.0.0\n")).toEqual({
      commands: [view, "bunx changeset publish --tag latest-1"],
      exitCode: 0,
      latest: [false],
    });
  });

  it("publishes nothing when the registry gives no version", () => {
    for (const answer of ["", new Error("npm view failed")]) {
      expect(record(answer)).toEqual({ commands: [view], exitCode: undefined, latest: [] });
    }
  });

  it("returns the exit code of changeset publish", () => {
    expect(record("1.7.1\n", 3).exitCode).toBe(3);
  });
});

describe("releaseNotes", () => {
  const changelog = [
    "# dx-styles",
    "",
    "## 1.7.10",
    "",
    "### Patch Changes",
    "",
    "- Ten.",
    "",
    "## 1.7.1",
    "",
    "### Patch Changes",
    "",
    "- One, with a code block:",
    "",
    "  ```md",
    "  ## 1.7.1",
    "  ```",
    "",
    "## 1.7.0",
    "",
    "- Zero.",
    "",
  ].join("\n");

  it("gives the entry of the version, without its heading", () => {
    expect(releaseNotes(changelog, "1.7.10")).toBe("### Patch Changes\n\n- Ten.\n");
    expect(releaseNotes(changelog, "1.7.1")).toBe(
      "### Patch Changes\n\n- One, with a code block:\n\n  ```md\n  ## 1.7.1\n  ```\n",
    );
    expect(releaseNotes(changelog, "1.7.0")).toBe("- Zero.\n");
  });

  it("stops when the version has no entry", () => {
    expect(() => releaseNotes(changelog, "1.7.2")).toThrow("CHANGELOG.md has no entry for 1.7.2");
    expect(() => releaseNotes("## 1.7.2\n\n## 1.7.1\n", "1.7.2")).toThrow(
      "CHANGELOG.md has no entry for 1.7.2",
    );
  });

  // The publish job runs this test before it publishes, so a version without an
  // entry stops there and not after npm has it.
  it("finds the entry of the current version", () => {
    const { version } = JSON.parse(readFileSync(join(projectRoot, "package.json"), "utf8")) as {
      readonly version: string;
    };

    expect(releaseNotes(readFileSync(join(projectRoot, "CHANGELOG.md"), "utf8"), version)).toMatch(
      /^### (Major|Minor|Patch) Changes\n/u,
    );
  });
});

describe("the release workflow", () => {
  interface Step {
    readonly env?: Readonly<Record<string, string>>;
    readonly id?: string;
    readonly if?: string;
    readonly name: string;
    readonly run?: string;
    readonly with?: Readonly<Record<string, unknown>>;
  }

  const workflow = Bun.YAML.parse(
    readFileSync(join(projectRoot, ".github", "workflows", "release.yml"), "utf8"),
  ) as { readonly jobs: { readonly publish: { readonly steps: readonly Step[] } } };
  const { steps } = workflow.jobs.publish;

  let workRoot = "";
  let binRoot = "";
  let calls = "";
  let output = "";

  /** Puts a shell script on the `PATH` of the test's processes; it logs its arguments, one a line. */
  async function stub(name: string, body: string): Promise<void> {
    const file = join(binRoot, name);
    await writeFile(
      file,
      `#!/bin/sh\nprintf '%s' ${name} >> "$CALLS"\nprintf ' <%s>' "$@" >> "$CALLS"\necho >> "$CALLS"\n${body}\n`,
    );
    chmodSync(file, 0o755);
  }

  function readCalls(): string[] {
    return existsSync(calls) ? readFileSync(calls, "utf8").trim().split("\n") : [];
  }

  /** Runs a command with nothing of this process's environment but the scripts of the test. */
  function runIsolated(command: string, args: readonly string[], env: Record<string, string> = {}) {
    return spawnSync(command, args, {
      cwd: workRoot,
      encoding: "utf8",
      env: { CALLS: calls, GITHUB_OUTPUT: output, HOME: workRoot, PATH: binRoot, ...env },
    });
  }

  beforeAll(async () => {
    const tempRootBase = join(projectRoot, ".tmp", "release-tests");
    await mkdir(tempRootBase, { recursive: true });
    workRoot = await mkdtemp(join(tempRootBase, "run-"));
    binRoot = join(workRoot, "bin");
    calls = join(workRoot, "calls.txt");
    output = join(workRoot, "output.txt");
    await mkdir(binRoot);
    symlinkSync(process.execPath, join(binRoot, "bun"));
  });

  afterAll(async () => {
    if (workRoot !== "") {
      await rm(workRoot, { force: true, recursive: true });
    }
  });

  async function runReleaseScript(npm: string, changeset: string) {
    await rm(calls, { force: true });
    await rm(output, { force: true });
    await stub("npm", npm);
    await stub("bunx", changeset);
    const result = runIsolated(process.execPath, [join(projectRoot, "tooling", "release.ts")]);

    return {
      calls: readCalls(),
      output: existsSync(output) ? readFileSync(output, "utf8") : "",
      status: result.status,
      stderr: result.stderr,
      stdout: result.stdout,
    };
  }

  it("reads the new tag from the stdout of the release script", async () => {
    const result = await runReleaseScript(
      "echo 1.7.1",
      'echo "success packages published successfully:"; echo "New tag:  v1.7.2"',
    );

    expect(result).toEqual({
      calls: ["npm <view> <dx-styles> <dist-tags.latest>", "bunx <changeset> <publish>"],
      output: "isLatest=true\n",
      status: 0,
      stderr: "",
      stdout: "success packages published successfully:\nNew tag:  v1.7.2\n",
    });
  });

  it("gets latest-1 and the exit code of changeset publish from the release script", async () => {
    const result = await runReleaseScript("echo 2.0.1", "echo failed; exit 3");

    expect(result).toEqual({
      calls: [
        "npm <view> <dx-styles> <dist-tags.latest>",
        "bunx <changeset> <publish> <--tag> <latest-1>",
      ],
      output: "isLatest=false\n",
      status: 3,
      stderr: "",
      stdout: "failed\n",
    });
  });

  it("stops before it publishes when npm fails or answers nothing", async () => {
    for (const npm of ["exit 1", "exit 0", "echo 1.7.1; exit 1"]) {
      const result = await runReleaseScript(npm, "echo published");

      expect(result.calls, npm).toEqual(["npm <view> <dx-styles> <dist-tags.latest>"]);
      expect(result.output, npm).toBe("");
      expect(result.status, npm).toBe(1);
      expect(result.stdout, npm).toBe("");
      expect(result.stderr, npm).toStartWith("dx-styles release: ");
      expect(result.stderr, npm).toContain("Nothing was published.");
    }
  });

  it("creates the GitHub release at the version commit, with the mark of the chosen tag", async () => {
    const publish = steps.findIndex((step) => step.name === "Publish");
    const create = steps[publish + 1];
    expect(steps[publish].id).toBe("changesets");
    expect(steps[publish].with).toEqual({
      createGithubReleases: false,
      publish: "bun run release",
    });
    expect(create.if).toBe("steps.changesets.outputs.published == 'true'");
    // Without the token `gh` would fail when npm already has the version.
    expect(create.env).toEqual({
      GITHUB_TOKEN: "${{ secrets.GITHUB_TOKEN }}",
      IS_LATEST: "${{ steps.changesets.outputs.isLatest }}",
    });

    await rm(calls, { force: true });
    await stub("gh", 'cp "$RUNNER_TEMP/release-notes.md" "$RUNNER_TEMP/published-notes.md"');
    await writeFile(join(workRoot, "package.json"), JSON.stringify({ version: "1.7.2" }));
    await writeFile(
      join(workRoot, "CHANGELOG.md"),
      "# dx-styles\n\n## 1.7.2\n\n### Patch Changes\n\n- Two.\n\n## 1.7.1\n\n- One.\n",
    );
    symlinkSync(join(projectRoot, "tooling"), join(workRoot, "tooling"));
    symlinkSync("/bin/cp", join(binRoot, "cp"));

    // The default shell of a `run` step.
    const result = runIsolated("/bin/bash", ["-e", "-c", create.run ?? ""], {
      GITHUB_SHA: "0123456789abcdef0123456789abcdef01234567",
      IS_LATEST: "false",
      RUNNER_TEMP: workRoot,
    });

    expect(result.stderr).toBe("");
    expect(result.status).toBe(0);
    expect(readCalls()).toEqual([
      [
        "gh <release> <create> <v1.7.2>",
        "<--title> <v1.7.2>",
        "<--target> <0123456789abcdef0123456789abcdef01234567>",
        "<--latest=false>",
        `<--notes-file> <${join(workRoot, "release-notes.md")}>`,
      ].join(" "),
    ]);
    expect(readFileSync(join(workRoot, "published-notes.md"), "utf8")).toBe(
      "### Patch Changes\n\n- Two.\n",
    );
  });
});
