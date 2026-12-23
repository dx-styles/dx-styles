import { solidStart } from "@solidjs/start/config";
import { nitro } from "nitro/vite";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [solidStart(), nitro()],
  // The dependencies resolve from the folder of the hosts' lockfile.
  server: { fs: { allow: ["../.."] } },
  ssr: { noExternal: ["acme", "northwind"] },
});
