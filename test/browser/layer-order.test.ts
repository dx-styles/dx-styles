import { describe, expect, test } from "vitest";

import {
  applicationWithReset,
  firstLibraryNamingApplicationLayers,
  libraryNamingApplicationLayers,
  nestedSublayer,
  secondLibraryNamingApplicationLayers,
  tailwindLike,
} from "./cascade-sheets";
import { boxOf } from "./render";

// Expected values: the same cases in headless Chrome 158, kept with the 2.0 design.
describe("layer order of library and application CSS", () => {
  test("application layers alone: utilities beat reset", () => {
    expect(boxOf([applicationWithReset])).toEqual({
      marginTop: "16px",
      paddingTop: "0px",
    });
  });

  test("library CSS that names the application's layers, then the application: reset is appended last and beats utilities", () => {
    expect(
      boxOf([libraryNamingApplicationLayers, applicationWithReset]),
    ).toEqual({
      marginTop: "0px",
      paddingTop: "5px",
    });
  });

  test("application first, then library CSS that names its layers", () => {
    expect(
      boxOf([applicationWithReset, libraryNamingApplicationLayers]),
    ).toEqual({
      marginTop: "16px",
      paddingTop: "5px",
    });
  });

  test("library CSS first, then Tailwind-like CSS: the utility wins", () => {
    expect(boxOf([libraryNamingApplicationLayers, tailwindLike])).toEqual({
      marginTop: "0px",
      paddingTop: "8px",
    });
  });

  test("Tailwind-like CSS first, then library CSS: the library layer is appended last and wins", () => {
    expect(boxOf([tailwindLike, libraryNamingApplicationLayers])).toEqual({
      marginTop: "0px",
      paddingTop: "5px",
    });
  });

  test("a nested sublayer loses to its parent layer's own rule despite higher specificity", () => {
    expect(boxOf([nestedSublayer])).toEqual({
      marginTop: "0px",
      paddingTop: "5px",
    });
  });

  test("two libraries that name the application's layers, then Tailwind-like CSS: the second library is above utilities", () => {
    expect(
      boxOf([
        firstLibraryNamingApplicationLayers,
        secondLibraryNamingApplicationLayers,
        tailwindLike,
      ]),
    ).toEqual({ marginTop: "0px", paddingTop: "7px" });
  });
});
