import { computed, Directive, input } from "@angular/core";
import { recipe, type RecipeVariantProps } from "dx-styles";

const button = recipe({
  base: { display: "inline-flex", borderRadius: "6px" },
  variants: {
    variant: {
      solid: {
        backgroundColor: "rgb(24, 24, 27)",
        color: "rgb(250, 250, 250)",
      },
      outline: {
        backgroundColor: "rgb(255, 255, 255)",
        color: "rgb(24, 24, 27)",
      },
    },
    size: {
      sm: { padding: "4px 12px" },
      md: { padding: "8px 16px" },
    },
  },
  defaultVariants: { variant: "solid", size: "md" },
});

type ButtonProps = RecipeVariantProps<typeof button>;

/** A directive as a library that is copied into the application gives it: its recipe is beside it. */
@Directive({
  selector: "button[uiButton]",
  host: { "[class]": "classes()" },
})
export class UiButton {
  readonly variant = input<ButtonProps["variant"]>("solid");
  readonly size = input<ButtonProps["size"]>("md");
  protected readonly classes = computed(() =>
    button({ variant: this.variant(), size: this.size() }),
  );
}
