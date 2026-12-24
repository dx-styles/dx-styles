import { createGlobalTheme } from "dx-styles";

import { accent, code, tokens } from "./contract";
import { inks } from "./inks";

createGlobalTheme(
  ":root",
  tokens,
  {
    color: {
      paper: "light-dark(#ffffff, #101010)",
      panel: "light-dark(#f4f4f3, #1b1b1b)",
      text: "light-dark(#111111, #f3f3f1)",
      muted: "light-dark(#575757, #aeaeab)",
      rule: "light-dark(#d9d9d7, #353535)",
      yellow: "#ffd800",
      pink: "#ff3d8b",
      blue: "#2bb8ff",
      black: "#111111",
    },
    font: {
      sans: '"Instrument Sans", "Helvetica Neue", Arial, sans-serif',
      mono: '"Martian Mono", ui-monospace, Menlo, Consolas, monospace',
    },
  },
  { extra: { colorScheme: "light dark" } },
);

createGlobalTheme(":root", accent, inks.vermilion.accent);

createGlobalTheme(":root", code, {
  foreground: tokens.color.text,
  background: tokens.color.panel,
  "token-constant": "light-dark(#a83200, #ff9d7a)",
  "token-string": "light-dark(#1d6b06, #93dc74)",
  "token-string-expression": "light-dark(#1d6b06, #93dc74)",
  "token-comment": tokens.color.muted,
  "token-keyword": "light-dark(#ad1457, #ff8fbd)",
  "token-parameter": tokens.color.text,
  "token-function": "light-dark(#2a37a8, #a9b8ff)",
  "token-punctuation": tokens.color.muted,
  "token-link": "light-dark(#2a37a8, #a9b8ff)",
});
