import { Card, dimTheme } from "@acme/solid";

/** Loaded lazily, with the kit's stylesheet that only it needs. */
export default function Cards() {
  return (
    <>
      <Card id="card" title="Card">
        Text
      </Card>
      <Card id="card-gap" title="Card" gap="20px">
        Text
      </Card>
      <div id="dim" class={dimTheme}>
        <Card id="dim-card" title="Card">
          Text
        </Card>
      </div>
    </>
  );
}
