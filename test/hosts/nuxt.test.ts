import { join } from "node:path";

import { describeChainHost } from "./chain-host.ts";
import { runIn, startServer } from "./hosts.ts";

const quiet = { NUXT_TELEMETRY_DISABLED: "1" };

describeChainHost({
  app: "nuxt",
  build: (dir) => runIn(dir, "nuxi", ["build"], quiet),
  modes: { dev: "nuxi dev", production: "the built server" },
  route: (route) => join("app/pages", `${route}.vue`),
  start: (dir, mode, port) =>
    mode === "production"
      ? startServer(
          dir,
          process.execPath,
          [join(dir, ".output/server/index.mjs")],
          port,
          quiet,
        )
      : startServer(
          dir,
          "nuxi",
          ["dev", "--host", "127.0.0.1", "--port", String(port)],
          port,
          quiet,
        ),
  title: "Nuxt",
});
