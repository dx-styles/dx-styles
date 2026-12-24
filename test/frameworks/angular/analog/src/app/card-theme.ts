import { createTheme } from "dx-styles";

import { cardVars } from "./card-vars";

/** A theme of the application's cards, for any element around them. */
export const roomyCards = createTheme(
  cardVars,
  { padding: "24px" },
  { name: "app-roomy-cards", partial: true, extra: { fontSize: "20px" } },
);
