import { describe, expect, test } from "vitest";

import { classOf, cssOf, element, fixtures, inFrameAsync, property } from "./cascade-frame";

// The order of the cascade option's layers on built output, read in every engine of the runner.
// Expected values: the cascade's rules for the layers that the statement declares.

const bothOrders = <T>(sheets: readonly T[]) => [sheets, [...sheets].reverse()];

const minifiers = ["lightningcss-vite", "lightningcss-latest", "esbuild", "cssnano"];
const builds = ["stylis", "none"].flatMap((build) => [build, ...minifiers.map((minifier) => `${build}-${minifier}`)]);

describe.each(builds)("the roles under cascade, built with %s", (build) => {
  const themes = `order-themes-${build}`;
  const components = `order-components-${build}`;

  test("a component rule beats a theme rule for any load order of the two modules", async () => {
    for (const sheets of bothOrders([cssOf(themes), cssOf(components)])) {
      await inFrameAsync(sheets, `<div class="${classOf(themes, "theme")} ${classOf(components, "box")}"></div>`, (frame) => {
        expect(property(frame, "div", "--acme-probe")).toBe("components");
      });
    }
  });

  test("components.reset ranks below every component rule, its more specific selector included", async () => {
    await inFrameAsync(
      [cssOf(components)],
      `<div class="${classOf(components, "part")}"><span id="child" class="${classOf(components, "child")}"></span></div>`,
      (frame) => {
        expect(property(frame, "#child", "--acme-probe")).toBe("components");
      },
    );
  });

  test("& > * in reset matches the part's children and not their children", async () => {
    await inFrameAsync(
      [cssOf(components)],
      `<div class="${classOf(components, "part")}"><p id="child">a<span id="grandchild" style="display:block">b</span></p></div>`,
      (frame) => {
        expect(property(frame, "#child", "margin-top")).toBe("7px");
        expect(property(frame, "#grandchild", "margin-top")).toBe("0px");
      },
    );
  });

  test("a nested key beats a declaration that the style gives after it", async () => {
    await inFrameAsync([cssOf(components)], `<div class="${classOf(components, "level")}"></div>`, (frame) => {
      expect(property(frame, "div", "--acme-probe")).toBe("media");
      expect(property(frame, "div", "margin-top")).toBe("3px");
    });
  });

  test("a trailing hand-written layer ranks last, named and not named by the application's statement", async () => {
    const box = classOf(components, "box");
    const trailing = `@layer acme-final { .${box} { --acme-probe: final } }`;
    for (const statement of ["@layer acme, acme-final;", "@layer acme;"]) {
      for (const sheets of bothOrders([cssOf(components), trailing])) {
        await inFrameAsync([statement, ...sheets], `<div class="${box}"></div>`, (frame) => {
          expect(property(frame, "div", "--acme-probe")).toBe("final");
        });
      }
    }
  });
});

describe("a kit's page-wide base styles", () => {
  test(":global() element rules inside @layer reset apply to a kit element and to an application element", async () => {
    await inFrameAsync(
      [cssOf("page-wide-stylis")],
      `<div class="${classOf("page-wide-stylis", "part")}"><h2 id="kit">a</h2></div><main><h2 id="app">b</h2></main>`,
      (frame) => {
        expect(property(frame, "#kit", "margin-top")).toBe("11px");
        expect(property(frame, "#app", "margin-top")).toBe("11px");
      },
    );
  });
});

describe("the reach of & :where(<element>) in a reset", () => {
  const acme = (binding: string) => classOf("reset-acme", binding);
  const northwind = (binding: string) => classOf("reset-northwind", binding);
  const kits = [cssOf("reset-acme"), cssOf("reset-northwind")];

  test("leaves an application element outside the kit's part alone", async () => {
    await inFrameAsync(kits, `<div class="${acme("part")}"></div><button id="app">a</button>`, (frame) => {
      expect(property(frame, "#app", "padding-top")).not.toBe("13px");
    });
  });

  test("applies to an application child inside a kit part, on a property the application does not set", async () => {
    await inFrameAsync(kits, `<div class="${acme("part")}"><button id="child">a</button></div>`, (frame) => {
      expect(property(frame, "#child", "padding-top")).toBe("13px");
    });
  });

  test("a downstream's reset takes what it sets from a base component in its part, in both load orders: the documented trap", async () => {
    for (const sheets of bothOrders(kits)) {
      await inFrameAsync(
        sheets,
        `<div class="${northwind("part")}"><button id="base" class="${acme("button")}">a</button></div><div class="${northwind("ownPart")}"><button id="own" class="${acme("button")}">b</button></div>`,
        (frame) => {
          expect(property(frame, "#base", "padding-top")).toBe("21px");
          // The own-part form, on & in the part's own style, leaves the base component alone.
          expect(property(frame, "#own", "padding-top")).toBe("3px");
        },
      );
    }
  });

  test("a downstream's reset with a child combinator strips a base button that is a direct child of the part", async () => {
    await inFrameAsync(kits, `<div class="${northwind("childReset")}"><button id="base" class="${acme("button")}">a</button></div>`, (frame) => {
      expect(property(frame, "#base", "border-top-width")).toBe("0px");
    });
  });
});

describe("global themes on the element that has a theme class or attribute", () => {
  const read = async (sheets: readonly string[], html: string, width = 400) =>
    inFrameAsync(sheets, "<p></p>", (frame) => property(frame, "html", "--acme-probe"), { html, width });

  test("an attribute theme in themes beats the defaults for any load order of the two modules", async () => {
    for (const sheets of bothOrders([cssOf("global-defaults"), cssOf("global-attribute")])) {
      expect(await read(sheets, "")).toBe("defaults");
      expect(await read(sheets, 'data-acme-theme="dark"')).toBe("attribute");
    }
  });

  test("a theme under a media condition in a later sublayer beats a theme class while the condition holds", async () => {
    for (const sheets of bothOrders([cssOf("global-class"), cssOf("global-media")])) {
      expect(await read(sheets, 'class="acme-dark"')).toBe("media");
      expect(await read(sheets, 'class="acme-dark"', 200)).toBe("class");
    }
  });

  test("a theme class beats defaults on :where(:root) with the option layer and with no option", async () => {
    for (const option of ["layer", "none"]) {
      for (const sheets of bothOrders([cssOf(`global-where-${option}`), cssOf(`global-class-${option}`)])) {
        expect(await read(sheets, "")).toBe("defaults");
        expect(await read(sheets, 'class="acme-dark"')).toBe("class");
      }
    }
  });
});

describe("a base's !important over the kits built on it", () => {
  const acme = (binding: string) => classOf("reset-acme", binding);
  const northwind = (binding: string) => classOf("reset-northwind", binding);
  const kits = [cssOf("reset-acme"), cssOf("reset-northwind")];

  test("a base !important component rule beats a downstream's normal, !important and more specific !important declarations", async () => {
    for (const sheets of bothOrders(kits)) {
      for (const downstream of ["normal", "important", "importantSpecific"]) {
        await inFrameAsync(sheets, `<div class="${acme("important")} ${northwind(downstream)}"></div>`, (frame) => {
          expect(property(frame, "div", "color")).toBe("rgb(200, 0, 0)");
        });
      }
    }
  });

  test("a base !important theme value beats a downstream's normal, !important and more specific !important declarations", async () => {
    for (const sheets of bothOrders(kits)) {
      for (const downstream of ["flagNormal", "flagImportant", "flagSpecific"]) {
        await inFrameAsync(sheets, `<div class="${acme("theme")} ${northwind(downstream)}"></div>`, (frame) => {
          expect(property(frame, "div", "--acme-chip-flag")).toBe("base");
        });
      }
    }
  });

  test("the token route: a base's !important value that reads a token takes the downstream's token", async () => {
    for (const sheets of bothOrders(kits)) {
      await inFrameAsync(sheets, `<div class="${acme("theme")} ${northwind("tokenSetter")}"><div id="chip" class="${acme("tokenRoute")}"></div></div><div class="${acme("theme")}"><div id="outside" class="${acme("tokenRoute")}"></div></div>`, (frame) => {
        // The downstream's normal declaration of the token wins on its subtree.
        expect(property(frame, "#chip", "background-color")).toBe("rgb(5, 5, 5)");
        expect(property(frame, "#outside", "background-color")).toBe("rgb(9, 9, 9)");
      });
    }
  });

  test("the token route for a theme value: a base's !important theme value that reads a token takes the downstream's token", async () => {
    for (const sheets of bothOrders(kits)) {
      await inFrameAsync(sheets, `<div class="${acme("theme")} ${northwind("tokenSetter")}"><div id="chip" class="${acme("tokenBorder")}"></div></div><div class="${acme("theme")}"><div id="outside" class="${acme("tokenBorder")}"></div></div>`, (frame) => {
        // The custom property resolves where the theme declares it, on the element that also has the downstream's token.
        expect(property(frame, "#chip", "border-top-color")).toBe("rgb(5, 5, 5)");
        expect(property(frame, "#outside", "border-top-color")).toBe("rgb(9, 9, 9)");
      });
    }
  });

  test("a base forwards animation holds its end value over a downstream's normal declaration, not over its override of animation or its !important", async () => {
    for (const sheets of bothOrders(kits)) {
      for (const [downstream, expected] of [
        ["marginNormal", "17px"],
        ["animationOverride", "6px"],
        ["marginImportant", "4px"],
      ] as const) {
        await inFrameAsync(sheets, `<div class="${acme("forwards")} ${northwind(downstream)}"></div>`, async (frame) => {
          await Promise.all(element(frame, "div").getAnimations().map((animation) => animation.finished));
          expect(property(frame, "div", "margin-left")).toBe(expected);
        });
      }
    }
  });
});

describe("a second build in acme.utilities", () => {
  const button = () => classOf("utilities", "button");
  const textRed = () => classOf("utilities", "textRed");

  test("an application that imports the utilities module first ranks acme.utilities below the main sublayers: the utility loses, pinned", async () => {
    await inFrameAsync([cssOf("utilities-app")], `<div class="${button()} ${textRed()}"></div>`, (frame) => {
      expect(property(frame, "div", "color")).toBe("rgb(0, 0, 255)");
    });
  });

  test("the second build's CSS loaded first loses in the same way: pinned", async () => {
    await inFrameAsync([cssOf("utilities-second"), cssOf("utilities-main")], `<div class="${button()} ${textRed()}"></div>`, (frame) => {
      expect(property(frame, "div", "color")).toBe("rgb(0, 0, 255)");
    });
  });

  test("the built module imports its own CSS and not the statement file that its source imports", () => {
    const js = cssOf("utilities-module-js");

    expect(js).toMatch(/import\s*["'][^"']*text\.styles[^"']*\.css["']/u);
    expect(js).not.toContain("layers.css");
  });
});

describe("two WyW plugin instances in one Vite build", () => {
  const name = (variant: string) => `two-instances-${variant}`;
  const element2 = (variant: string) =>
    `<div class="${classOf(name(variant), "uiTheme")} ${classOf(name(variant), "uiButton")} ${classOf(name(variant), "appButton")}"></div>`;

  for (const variant of ["disjoint-app-first", "disjoint-kit-first"]) {
    test(`with disjoint include patterns (${variant}), the application's statement makes its rule win and the keyframes name is defined`, async () => {
      await inFrameAsync(["@layer ui, app;", cssOf(name(variant))], element2(variant), (frame) => {
        expect(property(frame, "div", "--acme-probe")).toBe("app");
        expect(element(frame, "div").getAnimations().length).toBe(1);
        // The kit's contract, read across the instances.
        expect(property(frame, "div", "border-top-color")).toBe("rgb(0, 128, 0)");
      });
    });

    // The CSS that the bundler puts first differs between versions of WyW.
    test(`with disjoint include patterns (${variant}) and no statement, the layer that the file opens last wins`, async () => {
      const css = cssOf(name(variant));
      const layers = new Set([...css.matchAll(/@layer (app|ui)\b/gu)].map(([, layer]) => layer));

      expect(layers.size).toBe(2);
      await inFrameAsync([css], element2(variant), (frame) => {
        expect(property(frame, "div", "--acme-probe")).toBe([...layers][1]);
      });
    });
  }

  test("the application composes the kit's style handle, read across the instances: its declarations join the application's rule", async () => {
    for (const variant of ["disjoint-app-first", "disjoint-kit-first"]) {
      await inFrameAsync([cssOf(name(variant))], `<div class="${classOf(name(variant), "appComposed")}"></div>`, (frame) => {
        expect(property(frame, "div", "color")).toBe("rgb(0, 0, 255)");
        expect(property(frame, "div", "--acme-probe")).toBe("ui");
        expect(property(frame, "div", "--acme-composed")).toBe("app");
      });
    }
  });

  test("an unfiltered application instance before the kit's moves the kit's rules into the application's layer, with no error", () => {
    expect(cssOf(name("app-unfiltered-before-kit"))).toMatch(/@layer app\.components\s*\{[^}]*\.uiButton_/u);
  });

  test("an unfiltered application instance after the kit's leaves the kit's rules in its layer", () => {
    expect(cssOf(name("app-unfiltered-after-kit"))).toMatch(/@layer ui\.components\s*\{[^}]*\.uiButton_/u);
  });

  test("a displayName mismatch leaves the application's rule naming an undefined keyframes name: pinned", async () => {
    const variant = "displayName-mismatch";
    await inFrameAsync(["@layer ui, app;", cssOf(name(variant))], element2(variant), (frame) => {
      expect(element(frame, "div").getAnimations().length).toBe(0);
    });
  });

  test("the fixture built every variant", () => {
    expect(Object.keys(fixtures().css).filter((key) => key.startsWith("two-instances-")).length).toBe(5);
  });
});
