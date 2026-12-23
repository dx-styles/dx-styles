import {
  AngularNodeAppEngine,
  createNodeRequestHandler,
  isMainModule,
  writeResponseToNodeResponse,
} from "@angular/ssr/node";
import express from "express";
import { join } from "node:path";

const app = express();
const angular = new AngularNodeAppEngine();

app.use(
  express.static(join(import.meta.dirname, "../browser"), {
    index: false,
    redirect: false,
  }),
);
app.use((request, response, next) => {
  angular
    .handle(request)
    .then((rendered) =>
      rendered ? writeResponseToNodeResponse(rendered, response) : next(),
    )
    .catch(next);
});

if (isMainModule(import.meta.url))
  app.listen(Number(process.env["PORT"]), "127.0.0.1");

/** What `ng serve` and the prerendering of `ng build` call. */
export const reqHandler = createNodeRequestHandler(app);
