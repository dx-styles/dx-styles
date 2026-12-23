import { fileURLToPath } from "node:url";

// Next.js and the other dependencies resolve from the folder of the hosts' lockfile.
const hosts = fileURLToPath(new URL("../..", import.meta.url));

export default {
  outputFileTracingRoot: hosts,
  transpilePackages: ["acme", "northwind"],
  turbopack: { root: hosts },
};
