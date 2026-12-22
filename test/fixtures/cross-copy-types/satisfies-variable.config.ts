import type { WywInJsProcessorOptions } from "@wyw-in-js/shared";
import type { DxStylesProcessorOptions } from "dx-styles";

// The options in a separate variable.
const options = { cascade: { layer: "acme" } } satisfies DxStylesProcessorOptions;

export const processors: WywInJsProcessorOptions = { dxStyles: options };
