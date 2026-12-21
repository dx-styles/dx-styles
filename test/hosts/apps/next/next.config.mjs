import { fileURLToPath } from "node:url";

import { withWyw } from "@wyw-in-js/nextjs";

// The copy runs in test/hosts/.tmp/<app>/; Next.js and the other dependencies resolve from
// test/hosts/, the folder of the hosts' lockfile, which Turbopack must take as its root.
const hosts = fileURLToPath(new URL("../..", import.meta.url));
// The application's own styles: cascade { layer: "app", after: ["northwind"] }, no classNameSlug.
const wyw = { displayName: true, processors: { dxStyles: { cascade: { layer: "app", after: ["northwind"] } } } };

export default withWyw({ outputFileTracingRoot: hosts, turbopack: { root: hosts } }, { loaderOptions: wyw, turbopackLoaderOptions: wyw });
