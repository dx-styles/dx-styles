// The errors of contracts and references where no build plugin runs. In a build
// the same calls stop it.
import {
  assignVars,
  createGlobalTheme,
  createTokenContract,
  defineParts,
  emptyValue,
  extendParts,
  fallbackVar,
  setVar,
  varName,
} from "dx-styles";

const calls = [
  () => createTokenContract({ "a b": null }, { prefix: "acme" }),
  () => createTokenContract({ gap: { $default: 4 } }, { prefix: "acme" }),
  () => createTokenContract({ gap: { $defualt: "4px" } }, { prefix: "acme" }),
  () => createTokenContract({ gap: null }, { catgory: "Palette", prefix: "acme" }),
  () => createTokenContract({ gap: null }, { declaredOn: ["root"], prefix: "acme" }),
  () => defineParts("acme-select", { root: { states: ["opne"] } }, { states: { open: true } }),
  () => extendParts({ root: { className: "acme-select" } }, {}),
  () => assignVars({ gap: "var(--a b)" }, { gap: "4px" }),
  () => setVar("--gap", "4px"),
  () => varName("var(--dx styles)"),
  () => fallbackVar("var(--a)", emptyValue, "4px"),
  () => createGlobalTheme(":root{", { gap: "var(--a)" }, { gap: "4px" }),
];

export const messages = calls.map((call) => {
  try {
    call();
    return "no error";
  } catch (error) {
    return error.message;
  }
});
