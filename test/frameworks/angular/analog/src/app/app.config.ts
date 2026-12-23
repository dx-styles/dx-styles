import { provideFileRouter, withExtraRoutes } from "@analogjs/router";
import type { ApplicationConfig } from "@angular/core";
import { provideClientHydration } from "@angular/platform-browser";

import { Home } from "./home";

export const appConfig: ApplicationConfig = {
  providers: [
    // Analog loads the routes of `pages/` lazily; `/` is in the application's entry.
    provideFileRouter(withExtraRoutes([{ path: "", component: Home }])),
    provideClientHydration(),
  ],
};
