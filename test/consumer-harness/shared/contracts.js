// Token contracts and references of an application. The application's build
// compiles this module, and the test runners load it without the build plugin:
// both must give the same values.
import {
  assignVars,
  createGlobalTheme,
  createTheme,
  createTokenContract,
  defineParts,
  emptyValue,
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

export const references = {
  assigned: assignVars(tokens, { color: { bg: "white", fg: emptyValue }, gap: 8 }),
  assignedHash: assignVars(card, { bg: "red" }),
  dark: createTheme(tokens, { gap: "8px" }, { name: "acme-app-dark", partial: true }),
  defaults: createGlobalTheme(":root", tokens, { color: { bg: "white" } }),
  chain: fallbackVar(tokens.color.bgHover, card.bg, "white"),
  emptyValue,
  names: [varName(tokens.gap), varName(card.bg)],
  parsed: parseVarRef(card.shadow),
  parts: defineParts(
    "acme-app-select",
    { root: { className: undefined, states: ["side"] }, itemIndicator: {} },
    { states: { open: true, side: ["top", "bottom"] } },
  ),
  set: setVar(tokens.color.fg, "red"),
};
