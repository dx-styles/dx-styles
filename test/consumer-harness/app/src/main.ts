import { Button, button, fadeIn, field, surface, theme, tokens } from "acme";
import { css, cx } from "dx-styles";
import type { ReactElement } from "react";

// The application's own styles read the library's published values.
export const panel = css({
  borderColor: tokens.color.brand,
  animationName: fadeIn,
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
