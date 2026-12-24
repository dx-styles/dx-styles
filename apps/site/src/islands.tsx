import { hydrateRoot } from "react-dom/client";

import { Separation } from "./separation/Separation";

const root = document.querySelector('[data-island="separation"]');

if (root) {
  hydrateRoot(root, <Separation />);
}
