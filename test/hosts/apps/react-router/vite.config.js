import { reactRouter } from "@react-router/dev/vite";
import wyw from "@wyw-in-js/vite";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [
    wyw({ displayName: true, include: [/app\/.*\.ts$/], processors: { dxStyles: { cascade: { layer: "app", after: ["northwind"] } } } }),
    reactRouter(),
  ],
  // The kits import their own CSS from their ESM entry: Vite bundles every kit of the chain for the server.
  ssr: { noExternal: ["acme", "northwind"] },
});
