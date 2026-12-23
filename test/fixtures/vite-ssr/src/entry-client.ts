import "@acme/styles/acme.css";

import { createElement } from "react";
import { hydrateRoot } from "react-dom/client";

import { App } from "./App";

const container = document.getElementById("app");
if (container) {
  hydrateRoot(container, createElement(App));
}
