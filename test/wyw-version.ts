import { createRequire } from "node:module";

const { version } = createRequire(import.meta.url)("@wyw-in-js/transform/package.json") as { version: string };

/**
 * Whether the installed WyW is of this version or newer. The suites run on the version in the lock
 * file and, in the Drift workflow, on the newest one.
 */
export function isWywAtLeast(minimum: string): boolean {
  return Bun.semver.order(version, minimum) >= 0;
}
