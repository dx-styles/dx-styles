import { describe, expect, test } from "vitest";

import {
  applicationWithReset,
  firstLibraryNamingApplicationLayers,
  libraryNamingApplicationLayers,
  libraryWithOwnLayers,
  secondLibraryNamingApplicationLayers,
  tailwindLike,
} from "./cascade-sheets";
import { boxOf } from "./render";

// Why a library's CSS never names the application's layers: when it does, the order of the
// stylesheets on the page changes the application's own cascade.
describe("library CSS that names the application's layers changes the application's cascade", () => {
  test("loaded first, it moves the application's reset layer above utilities", () => {
    expect(
      boxOf([libraryNamingApplicationLayers, applicationWithReset]).marginTop,
    ).toBe("0px");
  });

  test("loaded after Tailwind-like CSS, its layer lands above utilities", () => {
    expect(
      boxOf([tailwindLike, libraryNamingApplicationLayers]).paddingTop,
    ).toBe("5px");
  });

  test("two such libraries put the second one above utilities", () => {
    expect(
      boxOf([
        firstLibraryNamingApplicationLayers,
        secondLibraryNamingApplicationLayers,
        tailwindLike,
      ]).paddingTop,
    ).toBe("7px");
  });
});

// CSS Cascade 5, "Layer Ordering": layers are ordered by first appearance, and for normal
// declarations a later layer wins.
describe("library CSS with only its own layers, loaded before the application's CSS", () => {
  test("loses to the application's utilities", () => {
    expect(boxOf([libraryWithOwnLayers, tailwindLike])).toEqual({
      marginTop: "0px",
      paddingTop: "8px",
    });
  });

  test("leaves the application's reset below its utilities", () => {
    expect(boxOf([libraryWithOwnLayers, applicationWithReset])).toEqual({
      marginTop: "16px",
      paddingTop: "5px",
    });
  });
});
