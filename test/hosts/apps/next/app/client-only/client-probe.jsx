"use client";

import { box as acmeBox, theme as acmeTheme } from "acme";
import { box as northwindBox, theme as northwindTheme } from "northwind";

import { appBox, appButton, appCard, appField, appPulse, appTheme } from "../styles";

// The kits' CSS comes only through a client component.
export default function ClientProbe() {
  return (
    <>
      <div id="probe" className={[acmeTheme, acmeBox, northwindTheme, northwindBox, appTheme, appBox].join(" ")}>probe</div>
      <div id="kinds-client" className={[appCard, appPulse, appButton({ tone: "primary" }), appField({ size: "lg" }).root, appField().label].join(" ")}>kinds-client</div>
    </>
  );
}
