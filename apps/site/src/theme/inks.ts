/** Overprints of the site's three inks, with a text colour for each. */
export const inks = {
  vermilion: {
    label: "Vermilion",
    plates: ["yellow", "pink"],
    accent: { base: "#ff3d14", on: "#111111", text: "light-dark(#c42a06, #ff7a5c)" },
  },
  leaf: {
    label: "Leaf",
    plates: ["yellow", "blue"],
    accent: { base: "#35a50a", on: "#111111", text: "light-dark(#23710a, #6fd647)" },
  },
  iris: {
    label: "Iris",
    plates: ["pink", "blue"],
    accent: {
      base: "light-dark(#2a37a8, #8b98ff)",
      on: "light-dark(#ffffff, #111111)",
      text: "light-dark(#2a37a8, #a3adff)",
    },
  },
  pink: {
    label: "Pink",
    plates: ["pink"],
    accent: { base: "#ff3d8b", on: "#111111", text: "light-dark(#c4145e, #ff7fb2)" },
  },
} as const;

export type Ink = keyof typeof inks;
export type Plate = "yellow" | "pink" | "blue";

export const DEFAULT_INK: Ink = "vermilion";
export const inkNames = Object.keys(inks) as readonly Ink[];
