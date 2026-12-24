// A route added to a copy of the Next.js example: a kit's prebuilt CSS next to the application's
// own styles.
import "./kit.css";

import {
  appButton,
  appInlineStart,
  appRangeThumb,
  appRightToLeft,
  appSelectPicker,
  appTile,
  appTileFlat,
  appTileRaised,
  appTileRing,
} from "./styles";

export default function AcmePage() {
  return (
    <main className={`${appInlineStart} ${appRightToLeft}`}>
      <input className={appRangeThumb} type="range" />
      <select className={appSelectPicker}>
        <option>One</option>
      </select>
      <button
        className={appButton({ size: "sm", tone: "strong" })}
        type="button"
      >
        Save
      </button>
      <section className={`${appTile} ${appTileRaised}`}>
        <div className={`${appTile} ${appTileFlat} ${appTileRing}`} />
      </section>
    </main>
  );
}
