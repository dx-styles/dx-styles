import type { WywInJsProcessorOptions } from "@wyw-in-js/shared";
import { dxStylesProcessors } from "dx-styles";

// A member that only a later copy of the application has.
export const processors: WywInJsProcessorOptions = dxStylesProcessors({ cascade: { layer: "acme" }, futureOption: true });
