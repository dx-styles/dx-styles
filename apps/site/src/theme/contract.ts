import { createTokenContract } from "dx-styles";

/** The four inks of the site, the paper they print on, and the type. */
export const tokens = createTokenContract(
  {
    color: {
      paper: null,
      panel: null,
      text: null,
      muted: null,
      rule: null,
      yellow: null,
      pink: null,
      blue: null,
      black: null,
    },
    font: { sans: null, mono: null },
  },
  { prefix: "site" },
);

/** The colour that a visitor picks on the landing page. */
export const accent = createTokenContract(
  { base: null, on: null, text: null },
  { prefix: "site-accent" },
);

/** The names that shiki's CSS variables theme reads. */
export const code = createTokenContract(
  {
    foreground: null,
    background: null,
    "token-constant": null,
    "token-string": null,
    "token-string-expression": null,
    "token-comment": null,
    "token-keyword": null,
    "token-parameter": null,
    "token-function": null,
    "token-punctuation": null,
    "token-link": null,
  },
  { prefix: "site-code" },
);
