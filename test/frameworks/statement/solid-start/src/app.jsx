import "./global.css";
import "./kit.js";
import { Router } from "@solidjs/router";
import { FileRoutes } from "@solidjs/start/router";
import { onMount, Suspense } from "solid-js";

export default function App() {
  onMount(() => {
    document.body.dataset.hydrated = "yes";
  });
  return (
    <Router
      root={(props) => (
        <>
          <a id="to-eager" href="/eager">
            eager
          </a>
          <a id="to-lazy" href="/lazy">
            lazy
          </a>
          <Suspense>{props.children}</Suspense>
        </>
      )}
    >
      <FileRoutes />
    </Router>
  );
}
