import "@acme/styles/acme.css";
import "./app.css";

import { Badge, Button } from "@acme/solid";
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

      <div class={darkTheme}>
        <Button id="dark">Save</Button>
      </div>

      <Loading>
        <Cards />
      </Loading>
    </main>
  );
}
