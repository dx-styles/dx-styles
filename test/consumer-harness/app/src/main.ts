import {
  Button,
  button,
  buttonVars,
  fadeIn,
  field,
  menu,
  select,
  selectStyles,
  surface,
  theme,
} from "acme";
import { dark, defaults } from "acme/theme";
import { internals, tokens } from "acme/tokens";
import {
  assignVars,
  css,
  type CssVar,
  cx,
  type VarAssignments,
  variantAttributes,
  varName,
} from "dx-styles";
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

// The library's parts: a class for the markup, and selectors for styles.
export const popup = css({
  opacity: 1,
  [select.popup.is.side.top]: { color: "red" },
  [select.popup.not.side.any]: { color: "green" },
  [`${select.root.when.disabled} &`]: { opacity: 0.5 },
  [`${menu.root.when.open} &`]: { opacity: 0 },
});
export const popupClassName: string = cx(select.popup.className, popup);
// The chosen variants of the library's recipe, as the attributes of its popup.
export const popupAttributes = [
  variantAttributes(selectStyles),
  variantAttributes(selectStyles, { modal: true, size: "sm" }),
];
// @ts-expect-error the axis has no such value
variantAttributes(selectStyles, { size: "xl" });
// @ts-expect-error the part does not show this state
export const unlisted = select.root.is.open;
// @ts-expect-error the state has no such value
export const misspelledSide = select.popup.is.side.left;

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
