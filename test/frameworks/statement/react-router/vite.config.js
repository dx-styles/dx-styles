import { reactRouter } from "@react-router/dev/vite";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [reactRouter()],
  // The dependencies resolve from the folder of the hosts' lockfile.
  server: { fs: { allow: ["../.."] } },
  ssr: { noExternal: ["acme", "northwind"] },
});
