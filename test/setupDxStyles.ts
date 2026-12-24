import { mock } from "bun:test";

import * as testSupport from "../src/test-support";

await mock.module("dx-styles", () => ({ ...testSupport }));
