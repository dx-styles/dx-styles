import { expect, test } from "vitest";

import selectorStates from "../selector-states.json";

// A browser drops a rule whose selector it does not know, with the rules that a minifier has joined
// to it. So every engine has to know what `defineParts()` accepts in a state of a part.
test.each(selectorStates.accepted)("the engine knows $selector", ({ is, not, when }) => {
  for (const selector of [is.replace("&", ".card"), not.replace("&", ".card"), when]) {
    expect(CSS.supports(`selector(${selector})`), selector).toBe(true);
  }
});
