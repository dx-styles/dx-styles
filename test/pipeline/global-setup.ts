import { buildMatrix } from "./matrix";

/** Builds the pipeline matrix once, before any test file reads it. */
export default async function setup(): Promise<void> {
  await buildMatrix();
}
