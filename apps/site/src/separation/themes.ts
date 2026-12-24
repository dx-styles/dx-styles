import { createTheme } from "dx-styles";

import { inks } from "../theme/inks";
import { selectVars } from "./parts";

const values = (accent: { readonly base: string; readonly on: string }) => ({
  accent: accent.base,
  onAccent: accent.on,
});

export const themes = {
  vermilion: createTheme(selectVars, values(inks.vermilion.accent), {
    name: "site-vermilion",
    partial: true,
  }),
  leaf: createTheme(selectVars, values(inks.leaf.accent), { name: "site-leaf", partial: true }),
  iris: createTheme(selectVars, values(inks.iris.accent), { name: "site-iris", partial: true }),
  pink: createTheme(selectVars, values(inks.pink.accent), { name: "site-pink", partial: true }),
};
