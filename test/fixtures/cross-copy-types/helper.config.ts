import type { WywInJsProcessorOptions } from "@wyw-in-js/shared";
import { dxStylesProcessors } from "dx-styles";

export const processors: WywInJsProcessorOptions = dxStylesProcessors({ cascade: { layer: "acme" } });

// @ts-expect-error a misspelled key fails through the parameter
export const misspelled: WywInJsProcessorOptions = dxStylesProcessors({ cascdae: { layer: "acme" } });
