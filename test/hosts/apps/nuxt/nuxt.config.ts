const kits = ["acme", "northwind", "contoso", "globex"];

export default defineNuxtConfig({
  build: { transpile: kits },
  devtools: { enabled: false },
  telemetry: false,
  // Every kit of the chain, the bases too: the kits import their own CSS from their ESM entry.
  vite: { ssr: { noExternal: kits } },
});
