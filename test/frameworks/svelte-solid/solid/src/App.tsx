import "@acme/styles/acme.css";
import "./app.css";

import { Badge, Button, cardInternals, cardVars } from "@acme/solid";
import { darkTheme } from "@acme/styles";
import { createSignal, lazy, Loading } from "solid-js";

const Cards = lazy(() => import("./Cards"));

export default function App() {
  const [saved, setSaved] = createSignal(false);
  return (
    <main>
      <Button id="button">Save</Button>
      <Button id="variants" size="sm" tone="neutral">
        Save
      </Button>
      <Button id="square" class="square">
        Save
      </Button>
      <Button
        id="click"
        tone={saved() ? "neutral" : "primary"}
        onClick={() => setSaved(true)}
      >
        Save
      </Button>
      <div id="hidden" class="toolbar" data-acme-hidden />

      <Badge id="badge">New</Badge>
      <Badge id="badge-color" strong color="rgb(220, 38, 38)">
        New
      </Badge>
      <Badge id="badge-compact" compact>
        New
      </Badge>

      <div class={darkTheme}>
        <Button id="dark">Save</Button>
      </div>

      {/* The library's contracts as this build has them; after the click, as the client has them. */}
      <output id="contracts">
        {JSON.stringify({ cardInternals, cardVars, saved: saved() })}
      </output>

      <Loading>
        <Cards />
      </Loading>
    </main>
  );
}
