import { createTheme, createTokenContract } from "dx-styles";

/** The kit's public tokens. `defaults.css` sets their defaults. */
export const tokens = createTokenContract(
  { color: { brand: null, onBrand: null }, radius: { control: null } },
  { prefix: "acme" },
);

export const darkTheme = createTheme(tokens, {
  color: { brand: "rgb(196, 181, 253)", onBrand: "rgb(17, 24, 39)" },
  radius: { control: "6px" },
});

/** A theme of one token, with a class that applications know by its name. The other tokens stay as they are. */
export const dimTheme = createTheme(
  tokens,
  { color: { brand: "rgb(94, 234, 212)" } },
  { name: "acme-dim", partial: true, extra: { colorScheme: "dark" } },
);
