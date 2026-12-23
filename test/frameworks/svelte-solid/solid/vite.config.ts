import solid from "@solidjs/vite-plugin";
import { defineConfig } from "vite";

// No WyW: the application authors no styles. `start` with `ssr` renders on the server; the build
// writes a Node server, dist/server/node.js.
export default defineConfig(({ mode }) => ({
  plugins: [
    solid({
      ssr: true,
      start: { nodeServer: true },
      // In development Solid puts the CSS of the application's own modules into the server's HTML and
      // leaves out what a package imports. The test starts one server without this option.
      css:
        mode === "without-dev-inline"
          ? undefined
          : { devInline: { include: "**/node_modules/@acme/solid/**" } },
    }),
  ],
}));
