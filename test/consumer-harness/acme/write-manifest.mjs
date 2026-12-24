import { globSync, readFileSync, writeFileSync } from "node:fs";
import { collectStylingManifest } from "dx-styles/manifest";

const files = globSync("dist/**/*.wyw-in-js.json").map((file) =>
  JSON.parse(readFileSync(file, "utf8")),
);

writeFileSync(
  "styling-manifest.json",
  `${JSON.stringify(collectStylingManifest(files), null, 2)}\n`,
);
