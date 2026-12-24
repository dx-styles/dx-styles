import { buildExtension } from "../src/parts-core.js";
import DefinePartsProcessor from "./defineParts.js";

/** `extendParts()` adds to the parts of another module. A build treats it as `defineParts()`. */
export default class ExtendPartsProcessor extends DefinePartsProcessor {
  protected override readonly buildValue = buildExtension;

  protected override readonly preevalName = "preevalExtendParts";
}
