import { mergeApplicationConfig } from "@angular/core";
import { provideServerRendering, RenderMode, withRoutes } from "@angular/ssr";

import { appConfig } from "./app.config";

export const serverConfig = mergeApplicationConfig(appConfig, {
  providers: [
    provideServerRendering(
      withRoutes([
        { path: "", renderMode: RenderMode.Prerender },
        { path: "mistakes", renderMode: RenderMode.Prerender },
        { path: "**", renderMode: RenderMode.Server },
      ]),
    ),
  ],
});
