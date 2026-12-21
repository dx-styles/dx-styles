import { useEffect, useState } from "react";
import { box as acmeBox, theme as acmeTheme } from "acme";
import { box as northwindBox, theme as northwindTheme } from "northwind";

import { appBox, appTheme } from "../styles";

export default function Home() {
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => setHydrated(true), []);
  return (
    <main>
      <div id="probe" data-hydrated={hydrated ? "yes" : "no"} className={[acmeTheme, acmeBox, northwindTheme, northwindBox, appTheme, appBox].join(" ")}>
        probe
      </div>
    </main>
  );
}
