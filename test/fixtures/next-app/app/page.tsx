// The page imports each component by its module: the module of the library that calls dx-styles
// itself has lost its 'use client' directive in the library build, and Turbopack refuses a module
// whose directive follows an import.
import { Badge } from "acme/Badge";
import { ClientSplit } from "acme/ClientSplit";

import { harnessTitle } from "./styles";

export default function Home() {
  return (
    <main>
      <h1 className={harnessTitle}>acme on Next.js</h1>
      <Badge>New</Badge>
      <ClientSplit>Details</ClientSplit>
    </main>
  );
}
