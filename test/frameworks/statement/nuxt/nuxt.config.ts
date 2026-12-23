export default defineNuxtConfig({
  css: ["~/global.css"],
  devtools: { enabled: false },
  telemetry: false,
  vite: { ssr: { noExternal: ["acme", "northwind"] } },
});
