// An application that knows the library by its emitted declarations. A line that
// ends in `// error` must fail to compile, and every other line must compile.
import {
  buttonVars,
  compactToolbar,
  dark,
  defaults,
  emptyRing,
  ringColor,
  setSome,
  tokens,
  toolbarVars,
} from "acme-kit";
import { assignVars, createTheme, css, type CssVar, type VarAssignments } from "dx-styles";

export const leaves: readonly CssVar[] = [
  tokens.color.bg,
  tokens.color.primary,
  buttonVars.bgHover,
  toolbarVars.gap,
  ringColor,
];
export const assignments: readonly VarAssignments[] = [
  compactToolbar,
  emptyRing,
  assignVars(tokens, { color: { bg: "red" } }),
  setSome(toolbarVars, { gap: 0 }),
];
css(compactToolbar, { color: buttonVars.bg });
createTheme(tokens, { color: { bg: "white", fg: "black" } });
createTheme(defaults, { color: { bg: "white" } }, { name: dark, partial: true });
createTheme(defaults, { color: { bgg: "white" } }, { partial: true }); // error
createTheme(tokens, { color: { fg: "black" } }); // error
assignVars(tokens, { color: { bgg: "red" } }); // error
buttonVars.bgg; // error
