import { chromium, type Browser } from "playwright";
import { afterAll, beforeAll, describe, expect, test } from "vitest";

import { emptyValue } from "../../src/index";
import { matrixCases, readCase } from "./matrix";

// `emptyValue` through every build and minifier of the matrix: a class that sets it and a leaf with
// it as the default. Every tool must keep its text, and Chromium must read it as the empty value.
// `test/browser/empty-values.test.ts` runs the same text in the three engines.

const shadow = "rgb(1, 1, 1) 0px 1px 2px 0px";
const ring = "rgb(2, 2, 2) 0px 0px 0px 1px";

let browser: Browser | undefined;

beforeAll(async () => {
  browser = await chromium.launch();
});

afterAll(async () => {
  await browser?.close();
});

function classOf(css: string, binding: string): string {
  const className = new RegExp(`\\.(?<name>${binding}_[\\w-]+)`, "u").exec(css)?.groups?.name;
  if (className === undefined) {
    throw new Error(`The CSS has no class of ${binding}`);
  }
  return className;
}

/** The `box-shadow` of elements with the given classes, each in a page of its own CSS. */
async function shadowsOf(css: string, classNames: readonly string[]): Promise<string[]> {
  if (browser === undefined) {
    throw new Error("The browser did not start");
  }
  const page = await browser.newPage();
  try {
    await page.setContent(
      `<!doctype html><style>${css}</style>${classNames.map((name) => `<p class="${name}"></p>`).join("")}`,
    );
    return await page.$$eval("p", (elements) =>
      elements.map((element) => getComputedStyle(element).boxShadow),
    );
  } finally {
    await page.close();
  }
}

describe.each(
  matrixCases().map((matrixCase) => [matrixCase.name, matrixCase] as const),
)("%s", (_name, matrixCase) => {
  const prefixes = matrixCase.build === "next-example" ? ["tile", "appTile"] : ["tile"];

  test.each(prefixes)("%s: emptyValue is written, and works as a toggle and as a default", async (prefix) => {
    const css = (await readCase(matrixCase)).join("\n");
    const name = (binding: string) => classOf(css, `${prefix}${binding}`);
    const property = prefix === "tile" ? "--acme-tile" : "--acme-app-tile";

    expect(css).toContain(`${property}-raised:${emptyValue}`);
    expect(css.replaceAll(", ", ",")).toContain(`var(${property}-ring,${emptyValue})`);

    expect(
      await shadowsOf(css, [
        name(""),
        `${name("")} ${name("Raised")}`,
        `${name("")} ${name("Raised")} ${name("Ring")}`,
        `${name("")} ${name("Flat")}`,
        `${name("")} ${name("Flat")} ${name("Ring")}`,
      ]),
    ).toEqual(["none", shadow, `${ring}, ${shadow}`, "none", "none"]);
  });
});
