import { createTokenContract } from "dx-styles";

/** The application's own contracts, in a module that emits no CSS. */
export const cardVars = createTokenContract(
  { padding: { $default: "16px", $description: "The space in a card." } },
  { prefix: "app-card" },
);

export const cardInternals = createTokenContract(
  {
    padding: { $default: cardVars.padding },
    radius: { $default: "12px" },
  },
  { naming: "hash", prefix: "app-card-internal" },
);
