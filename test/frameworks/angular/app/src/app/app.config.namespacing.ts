import type { ApplicationConfig } from "@angular/core";
import {
  provideClientHydration,
  provideCssVarNamespacing,
} from "@angular/platform-browser";
import { provideRouter } from "@angular/router";

import { routes } from "./app.routes";

/** The configuration `css-var-namespacing`: Angular renames the custom properties of component CSS. */
export const appConfig: ApplicationConfig = {
  providers: [
    provideRouter(routes),
    provideClientHydration(),
    provideCssVarNamespacing("app"),
  ],
};
