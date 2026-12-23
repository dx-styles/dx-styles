import { fileURLToPath } from "node:url";

// Next.js and the other dependencies resolve from the folder of the hosts' lockfile.
const hosts = fileURLToPath(new URL("../..", import.meta.url));

export default {
  experimental: JSON.parse(process.env.EXPERIMENTAL ?? "{}"),
  outputFileTracingRoot: hosts,
  turbopack: {
    root: hosts,
    // Without `@import "tailwindcss"` in a stylesheet the loader leaves it as it is.
    rules: { "*.css": { loaders: ["@tailwindcss/turbopack"] } },
  },
};
