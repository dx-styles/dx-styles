import { tokens } from "@acme/styles";
import { createTheme, css } from "dx-styles";

/** The kit's tokens with the application's values. */
export const appTheme = createTheme(tokens, {
  color: { brand: "rgb(4, 120, 87)", onBrand: "rgb(236, 253, 245)" },
  radius: { control: "12px" },
});

/** Goes next to the classes of the kit's button, whose radius it replaces. */
export const square = css({ borderRadius: "0px" });
