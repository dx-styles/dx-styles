import { createTokenContract } from "dx-styles";

/** What an application may set on the badges. */
export const badgeVars = createTokenContract(
  { radius: { $default: "10px", $description: "The corners of a badge." } },
  { prefix: "acme-badge" },
);

/** What only this package sets. The names are hashed: nobody else writes them. */
export const badgeInternals = createTokenContract(
  {
    padding: { $default: "1px 8px" },
    radius: { $default: badgeVars.radius },
  },
  { naming: "hash", prefix: "acme-badge-internal" },
);
