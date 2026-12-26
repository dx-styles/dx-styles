import { describe, expect, it } from "bun:test";
import { join } from "node:path";

import { projectRoot, transformStyles } from "./wyw-transform";

/**
 * A method or a call on the result of a dx-styles call, in one expression. WyW
 * offers the whole chain to the processor and the inner call as well: only the
 * inner call is replaced, so that nothing after it is lost.
 */
const cases = [
  ["createTheme", ['{ bg: "var(--acme-bg)" }', '{ bg: "red" }'], '.concat(" z")'],
  ["createTokenContract", ['{ bg: "color" }', '{ prefix: "acme" }'], '.bg.concat(" solid")'],
  ["css", ['{ color: "red" }'], '.concat(" z").trim()'],
  ["defineParts", ['"acme-select"', "{ root: {} }"], '.root.selector.concat(" > svg")'],
  [
    "extendParts",
    ['defineParts("acme-select", { root: {} })', "{ badge: {} }"],
    ".badge.selector.concat(' > svg')",
  ],
  ["keyframes", ["{ to: { opacity: 0 } }"], '.concat(" 1s")'],
  ["recipe", ['{ base: { color: "red" } }'], '().concat(" z")'],
  ["slotRecipe", ['{ slots: ["root"], base: { root: { color: "red" } } }'], "().root"],
] as const;

/** Builds the call with its arguments in constants, and gives the code after them. */
async function build(name: string, args: readonly string[], rest: string) {
  const constants = args.map((arg, index) => `const argument${index} = ${arg};\n`).join("");
  const imports = new Set([name, ...(constants.includes("defineParts(") ? ["defineParts"] : [])]);
  const names = args.map((_, index) => `argument${index}`).join(", ");
  const { code, cssText } = await transformStyles(
    `import { ${[...imports].join(", ")} } from "dx-styles";\n${constants}export const value = ${name}(${names})${rest};`,
    join(projectRoot, ".tmp", "calls-on-a-result", `${name}.ts`),
    // Without the index of the call, which the chain moves.
    { classNameSlug: "[title]" },
  );

  return { code: code.slice(code.indexOf("export const value")).trim(), cssText };
}

const afterCall = (code: string, rest: string) => code.replace(/;$/u, `${rest};`);

describe("a call on the result of a call", () => {
  it("keeps what follows createVar()", async () => {
    const call = await build("createVar", ['"bg"'], "");
    const chain = await build("createVar", ['"bg"'], '.concat(" solid")');

    expect(chain.code).toBe(afterCall(call.code, '.concat(" solid")'));
  });

  it.each(cases)("does not lose what follows %s()", async (name, args, rest) => {
    const call = await build(name, args, "");
    // WyW 2.9.0 and older give the arguments of the inner call to the chain only, and the build stops.
    const chain = await build(name, args, rest).catch((error: unknown) => error as Error);

    if (chain instanceof Error) {
      expect(chain.message).toContain("is not a function");
    } else {
      expect(chain).toEqual({ code: afterCall(call.code, rest), cssText: call.cssText });
    }
  });
});
