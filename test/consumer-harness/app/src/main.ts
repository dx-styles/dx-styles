import { Button, button, fadeIn, field, surface, theme, tokens } from "acme";
import { css, cx } from "dx-styles";
import type { ReactElement } from "react";

// The application's own styles read the library's published values.
export const panel = css({
  borderColor: tokens.color.accent,
  animationName: fadeIn,
});

export const classNames: string = cx(
  theme,
  surface,
  panel,
  button({ tone: "muted" }),
  field().root,
);

export const saveButton: ReactElement = Button({ label: "Save", tone: "accent" });
