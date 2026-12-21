import { sveltekit } from "@sveltejs/kit/vite";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [sveltekit()],
  // Every kit of the chain, the bases too: the kits import their own CSS from their ESM entry.
  ssr: { noExternal: ["acme", "northwind", "contoso", "globex"] },
});
