import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";

export default defineConfig({
  build: { rolldownOptions: { input: ["index.html", "eager.html"] } },
  // Without `@import "tailwindcss"` in a stylesheet the plugin leaves it as it is.
  plugins: [tailwindcss()],
});
