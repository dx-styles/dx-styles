import { box as acmeBox, theme as acmeTheme } from "acme";
import { Probe as NorthwindProbe } from "northwind/probe.js";

import { appBox, appTheme } from "../styles";
import Hydrated from "../hydrated";

// northwind's CSS comes only through the kit's own "use client" component module.
export default function Page() {
  return (
    <main>
      <NorthwindProbe id="probe" className={[acmeTheme, acmeBox, appTheme, appBox].join(" ")} />
      <Hydrated />
    </main>
  );
}
