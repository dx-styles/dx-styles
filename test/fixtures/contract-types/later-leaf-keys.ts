// A kit built with a later 2.x, whose leaves have keys that this version does
// not know. A line that ends in `// error` must fail to compile, and every
// other line must compile.
import { aliases, flat, inherits, ownValue, runtime, today, untyped } from "acme-kit";
import { assignVars, type CssVar } from "dx-styles";

export const leaves: readonly CssVar[] = [
  flat.aliases,
  flat.inherits,
  flat.initial,
  flat.runtime,
  flat.syntax,
  aliases.color.bg,
  aliases.color.fg,
  inherits.color.bg,
  inherits.color.fg,
  runtime.color.bg,
  runtime.color.fg,
  today.color.bg,
  today.color.fg,
  untyped.any,
  untyped.unknown,
  ownValue.accent.$root,
  ownValue.accent.hover,
  ownValue.brand.$root,
  ownValue.gap.$root,
];
export const group: CssVar = ownValue.brand; // error
flat.syntaxx; // error
inherits.color.fgg; // error

assignVars(flat, { syntax: "red" });
assignVars(inherits, { color: { fg: "red" } });
assignVars(aliases, { color: { fg: "red" } });
assignVars(runtime, { color: { fg: "red" } });
assignVars(today, { color: { fg: "red" } });
assignVars(ownValue, { accent: { $root: "red" }, brand: { $root: "red" } });
assignVars(ownValue, { brand: "red" }); // error
assignVars(inherits, { colour: { fg: "red" } }); // error
assignVars(aliases, { color: { fgg: "red" } }); // error
