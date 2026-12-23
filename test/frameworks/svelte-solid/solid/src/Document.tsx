import { HydrationScript } from "@solidjs/web";
import type { ParentProps } from "solid-js";

/** The document of every page, which Solid renders on the server. */
export default function Document(props: ParentProps) {
  return (
    <html lang="en">
      <head>
        <meta charset="utf-8" />
        <title>A Solid application with kits built by dx-styles</title>
        <link rel="icon" href="data:," />
        {/* The application's statement. In a stylesheet that App.tsx imports it would come too late in
            development, where the CSS of a lazy component is above the CSS of the entry. */}
        <style>@layer reset, acme, acme-solid, app, acme-final;</style>
        <HydrationScript />
      </head>
      <body>{props.children}</body>
    </html>
  );
}
