import { tokens } from "@acme/styles";
import { createTheme, css } from "dx-styles";

/** The base kit's tokens with this kit's values. */
export const northwindTheme = createTheme(tokens, {
  color: { brand: "rgb(3, 105, 161)", onBrand: "rgb(240, 249, 255)" },
  radius: { control: "2px" },
});

/** Goes next to the classes of the base kit's button, whose radius it replaces. */
export const pill = css({ borderRadius: "999px" });
