import { createTokenContract } from "dx-styles";

/** What an application may set on the cards. */
export const cardVars = createTokenContract(
  { radius: { $default: "12px", $description: "The corners of a card." } },
  { prefix: "acme-card" },
);

/**
 * What only this library sets. This module emits no CSS either, so WyW's CLI publishes both calls as they
 * are written, and they run in the application. Unlike the call in stack-gap.styles.ts they give the names
 * of the stylesheet there: a contract makes its names, the hashed ones too, from its own prefix and keys.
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
