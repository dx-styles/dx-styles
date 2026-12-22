import { box as acmeBox, theme as acmeTheme } from "acme";
import { box as northwindBox, theme as northwindTheme } from "northwind";

import { appBox, appButton, appCard, appField, appPulse, appTheme } from "../styles";
import Hydrated from "../hydrated";

// The kits' CSS comes only through server components.
export default function Page() {
  return (
    <main>
      <div id="probe" className={[acmeTheme, acmeBox, northwindTheme, northwindBox, appTheme, appBox].join(" ")}>probe</div>
      <div id="kinds-server" className={[appCard, appPulse, appButton({ tone: "primary" }), appField({ size: "lg" }).root, appField().label].join(" ")}>kinds-server</div>
      <Hydrated />
    </main>
  );
}
