// A component module of an application that imports `dx-styles` directly. Its
// tests replace the whole module with `dx-styles/test-support`.
import { css, cx, recipe, slotRecipe } from "dx-styles";

export const card = css({ display: "grid", gap: 8 });

export const badge = recipe({
  base: { padding: 2 },
  variants: {
    tone: {
      accent: { color: "red" },
      muted: { color: "gray" },
    },
  },
  defaultVariants: { tone: "accent" },
});

export const field = slotRecipe({
  slots: ["root", "label"],
  base: { root: { display: "flex" }, label: { fontWeight: 600 } },
});

export function cardClassName(tone) {
  return cx(card, badge({ tone }), field().root);
}
