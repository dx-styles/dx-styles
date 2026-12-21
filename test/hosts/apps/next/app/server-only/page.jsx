import { box as acmeBox, theme as acmeTheme } from "acme";
import { box as northwindBox, theme as northwindTheme } from "northwind";

import { appBox, appTheme } from "../styles";
import Hydrated from "../hydrated";

// The kits' CSS comes only through server components.
export default function Page() {
  return (
    <main>
      <div id="probe" className={[acmeTheme, acmeBox, northwindTheme, northwindBox, appTheme, appBox].join(" ")}>probe</div>
      <Hydrated />
    </main>
  );
}
