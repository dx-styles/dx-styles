import {
  Button,
  button,
  buttonVars,
  fadeIn,
  field,
  internals,
  surface,
  theme,
  tokens,
} from "acme";
import { dark, defaults } from "acme/theme";
import { assignVars, css, type CssVar, cx, type VarAssignments, varName } from "dx-styles";
import type { ReactElement } from "react";

// The application's own styles read the library's published values.
export const panel = css({
  borderColor: tokens.color.brand,
  animationName: fadeIn,
  color: tokens.color.text,
  gap: tokens.gap,
  outlineWidth: internals.ring.width,
  "&:hover": { backgroundColor: buttonVars.bgHover },
});

export const classNames: string = cx(
  theme,
  surface,
  panel,
  button({ tone: "muted" }),
  field().root,
);

export const saveButton: ReactElement = Button({ label: "Save", tone: "brand" });

// What the harness compares with the application's CSS, read through the
// library's public values.
export const mutedButtonClassName: string = button({ tone: "muted" });
export const keyframesName: string = fadeIn;
export const darkClassName: string = dark;

// The library's contracts at run time, and their types in the library's declarations.
export const contracts = { buttonVars, defaults, internals, tokens };
export const buttonBackground: CssVar = buttonVars.bg;
export const assignments: VarAssignments = {
  ...assignVars(tokens, { color: { text: "navy" }, gap: 8 }),
  ...assignVars(buttonVars, { bg: "red" }),
  ...assignVars(internals, { ring: { width: "3px" } }),
};
export const gapName: `--${string}` = varName(tokens.gap);
// @ts-expect-error the contract has no such leaf
assignVars(tokens, { color: { txt: "navy" } });
// @ts-expect-error the contract has no such leaf
export const misspelled = internals.ring.widht;
