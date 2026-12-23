import { createTokenContract } from "dx-styles";

/** What an application may set on the cards. */
export const cardVars = createTokenContract(
  { radius: { $default: "12px", $description: "The corners of a card." } },
  { prefix: "acme-card" },
);

/**
 * What only this library sets. WyW's CLI publishes the calls of a module that emits no CSS as they are
 * written, so both run in the application and give the names of the stylesheet there.
 */
export const cardInternals = createTokenContract(
  {
    title: {
      padding: { $default: "4px" },
      radius: { $default: cardVars.radius },
    },
  },
  { naming: "hash", prefix: "acme-card-internal" },
);
