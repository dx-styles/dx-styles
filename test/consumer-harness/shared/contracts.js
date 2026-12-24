// Token contracts, references and parts of an application. The application's build
// compiles this module, and the test runners load it without the build plugin:
// both must give the same values.
import {
  assignVars,
  createGlobalTheme,
  createTheme,
  createTokenContract,
  defineParts,
  emptyValue,
  extendParts,
  fallbackVar,
  parseVarRef,
  setVar,
  varName,
} from "dx-styles";

export const tokens = createTokenContract(
  { color: { bg: null, bgHover: null, fg: { $name: "text" } }, gap: { $default: "4px" } },
  { case: "kebab", category: "Palette", declaredOn: ["themes"], prefix: "acme-app" },
);

export const card = createTokenContract(
  { bg: { $default: tokens.color.bg }, shadow: { $default: emptyValue } },
  { declaredOn: [], naming: "hash", prefix: "acme-app-card" },
);

const select = defineParts(
  "acme-app-select",
  { root: { className: undefined, states: ["side"] }, itemIndicator: {} },
  { states: { open: true, side: ["top", "bottom"] } },
);

export const references = {
  assigned: assignVars(tokens, { color: { bg: "white", fg: emptyValue }, gap: 8 }),
  assignedHash: assignVars(card, { bg: "red" }),
  dark: createTheme(tokens, { gap: "8px" }, { name: "acme-app-dark", partial: true }),
  defaults: createGlobalTheme(":root", tokens, { color: { bg: "white" } }),
  chain: fallbackVar(tokens.color.bgHover, card.bg, "white"),
  emptyValue,
  names: [varName(tokens.gap), varName(card.bg)],
  parsed: parseVarRef(card.shadow),
  extension: extendParts(
    select,
    { root: { states: ["busy", "open"] }, badge: { className: undefined, states: ["side"] } },
    { states: { busy: ["yes", "no"] } },
  ),
  parts: select,
  set: setVar(tokens.color.fg, "red"),
};
