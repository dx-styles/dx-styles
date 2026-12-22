import { describe, expect, test } from "vitest";

import {
  applicationNamingLibrary,
  applicationNamingTrailingLayer,
  applicationWithReset,
  firstLibraryNamingApplicationLayers,
  libraryComponents,
  libraryNamingApplicationLayers,
  libraryTrailingLayer,
  libraryWithOwnLayers,
  secondLibraryNamingApplicationLayers,
  tailwindLike,
} from "./cascade-sheets";
import { boxOf, computed, inFrame } from "./render";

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

  // The library's layers come first, so its trailing layer ranks below the application's layers
  // whether or not the application's statement names it.
  const disabledButton =
    '<button id="b" class="acme-btn text-red" data-disabled>x</button>';

  test("its trailing layer loses to utilities of an application statement that names only its first layer", () => {
    expect(
      inFrame(
        [libraryComponents, libraryTrailingLayer, applicationNamingLibrary],
        disabledButton,
        (frame) => computed(frame, "#b", "color"),
      ),
    ).toBe("rgb(255, 0, 0)");
  });

  test("its trailing layer loses to utilities even when the application's statement names it after them", () => {
    expect(
      inFrame(
        [libraryComponents, libraryTrailingLayer, applicationNamingTrailingLayer],
        disabledButton,
        (frame) => computed(frame, "#b", "color"),
      ),
    ).toBe("rgb(255, 0, 0)");
  });
});
