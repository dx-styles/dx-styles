import { join } from "node:path";

import { describeChainHost } from "./chain-host.ts";
import { runIn, startServer } from "./hosts.ts";

describeChainHost({
  app: "sveltekit",
  build: (dir) => runIn(dir, "vite", ["build"]),
  modes: { dev: "vite dev", production: "vite preview" },
  route: (route) => join("src/routes", route),
  start: (dir, mode, port) =>
    startServer(
      dir,
      "vite",
      [
        mode === "production" ? "preview" : "dev",
        "--host",
        "127.0.0.1",
        "--port",
        String(port),
        "--strictPort",
      ],
      port,
    ),
  title: "SvelteKit",
});
