import { createTokenContract, emptyValue } from "dx-styles";

import { overflowToolbar } from "./extensions.js";
import { toolbar } from "./parts.js";

export const tokens = createTokenContract(
  {
    color: {
      /** The page's background. */
      bg: null,
      fg: { $name: "text" },
      primary: { $default: "rebeccapurple", $stability: "experimental" },
    },
    gap: { $default: 0 },
  },
  { case: "kebab", category: "Palette", declaredOn: ["themes"], prefix: "acme" },
);

export const buttonVars = createTokenContract(
  {
    /** The background of a button; the palette's primary color by default. */
    bg: { $default: tokens.color.primary },
    bgHover: { $default: tokens.color.primary, $deprecated: "Use bg." },
  },
  { category: "Button", declaredOn: [], naming: "hash", prefix: "acme-button" },
);

// The list of places is once an option and once a key of a leaf, whose type the
// declarations print.
export const toolbarVars = createTokenContract(
  {
    gap: { $declaredOn: [toolbar.root, "themes"], $default: "4px" },
    ring: { $default: emptyValue },
    size: null,
  },
  { declaredOn: [toolbar.root], prefix: "acme-toolbar" },
);

export const overflowVars = createTokenContract(
  { width: null },
  { declaredOn: [overflowToolbar.item], prefix: "acme-overflow" },
);
