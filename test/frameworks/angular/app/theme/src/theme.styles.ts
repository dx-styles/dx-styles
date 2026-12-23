import { tokens } from "@acme/styles";
import { createTheme } from "dx-styles";

/** The kit's tokens with the application's values. */
export const appTheme = createTheme(tokens, {
  color: { brand: "rgb(4, 120, 87)", onBrand: "rgb(236, 253, 245)" },
  radius: { control: "12px" },
});
