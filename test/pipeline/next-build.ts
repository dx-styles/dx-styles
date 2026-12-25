// Production builds of Next.js applications inside `.tmp/pipeline/`. Each application carries its
// own browserslist, since Next.js would otherwise read the checkout's. The build runs from the
// checkout root, where `next` and `@wyw-in-js/nextjs` are installed, with Turbopack rooted there.
import { execFile } from "node:child_process";
import { mkdir, rm, symlink, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { join, relative } from "node:path";
import { promisify } from "node:util";

import { checkoutRoot, readCssFiles } from "./builds";

const run = promisify(execFile);
const require = createRequire(import.meta.url);

/** The browserslist that Next.js uses when a project has none, read from the installed `next`. */
export function nextDefaultBrowserslist(): string[] {
  // The module exports MODERN_BROWSERSLIST_TARGET as `module.exports`.
  const target =
    require("next/dist/shared/lib/modern-browserslist-target.js") as string[];
  return [...target];
}

export interface NextAppOptions {
  readonly browserslist: readonly string[];
  /** Extra keys of `experimental` in `next.config.mjs`. */
  readonly experimental?: Record<string, unknown>;
  /** Builds with webpack, whose CSS minimizer is another than Turbopack's. */
  readonly webpack?: boolean;
  /** The source of the application's own `next.config.mjs`. The default gives WyW no options. */
  readonly config?: string;
}

const defaultConfig = `import { withWyw } from "@wyw-in-js/nextjs";

export default withWyw({ reactStrictMode: true });
`;

/** Prepares an empty application directory with dx-styles linked into its `node_modules`. */
export async function prepareNextApp(
  dir: string,
  options: NextAppOptions,
): Promise<void> {
  await rm(dir, { force: true, recursive: true });
  await mkdir(join(dir, "node_modules"), { recursive: true });
  await symlink(
    checkoutRoot,
    join(dir, "node_modules", "dx-styles"),
    "junction",
  );
  const experimental = { agentUpgrade: false, ...options.experimental };
  await writeFile(join(dir, "app.config.mjs"), options.config ?? defaultConfig);
  // The same with what a build inside the checkout needs.
  await writeFile(
    join(dir, "next.config.mjs"),
    `import config from "./app.config.mjs";

export default {
  ...config,
  turbopack: { ...config.turbopack, root: ${JSON.stringify(checkoutRoot)} },
  experimental: ${JSON.stringify(experimental)},
};
`,
  );
  await writeFile(
    join(dir, "package.json"),
    `${JSON.stringify({ private: true, browserslist: options.browserslist }, null, 2)}\n`,
  );
}

export interface NextBuildResult {
  /** The text of every CSS file under `.next/static`, in path order. */
  readonly css: string[];
  readonly log: string;
}

/** Runs `next build` for the application in `dir` from the checkout root. */
export async function nextBuild(
  dir: string,
  options: Pick<NextAppOptions, "webpack"> = {},
): Promise<NextBuildResult> {
  const nextBin = join(
    checkoutRoot,
    "node_modules",
    "next",
    "dist",
    "bin",
    "next",
  );
  const { stdout, stderr } = await run(
    process.execPath,
    [
      nextBin,
      "build",
      ...(options.webpack === true ? ["--webpack"] : []),
      relative(checkoutRoot, dir),
    ],
    {
      cwd: checkoutRoot,
      env: { ...process.env, NEXT_TELEMETRY_DISABLED: "1", NO_COLOR: "1" },
      maxBuffer: 64 * 1024 * 1024,
    },
  );
  return {
    css: await readCssFiles(join(dir, ".next", "static")),
    log: `${stdout}\n${stderr}`,
  };
}
