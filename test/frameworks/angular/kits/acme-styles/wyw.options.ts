import { dxStylesProcessors } from "dx-styles";

/** The WyW options of every build of this package, so that all of them give the same names and layers. */
export const wywOptions = {
  displayName: true,
  prefixer: false,
  processors: dxStylesProcessors({ cascade: { layer: "acme" } }),
};
