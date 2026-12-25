import { defaults } from "./defaults";
import type { Demo } from "./demo";
import { exportedNames } from "./exportedNames";
import { oneLayer } from "./oneLayer";
import { publicNames } from "./publicNames";
import { reviewNames } from "./reviewNames";
import { states } from "./states";
import { themes } from "./themes";
import { variables } from "./variables";

/** The examples by name. A guide or a post shows one with `<!--demo name-->`. */
export const demos: Partial<Record<string, Demo>> = {
  "public-names": publicNames,
  "one-layer": oneLayer,
  states,
  variables,
  defaults,
  themes,
  "exported-names": exportedNames,
  "review-names": reviewNames,
};
