import type { WywInJsProcessorOptions } from "@wyw-in-js/shared";
import type { DxStylesProcessorOptions } from "dx-styles";

export const processors: WywInJsProcessorOptions = { dxStyles: { cascade: { layer: "acme" } } satisfies DxStylesProcessorOptions };
