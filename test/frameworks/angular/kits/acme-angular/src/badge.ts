import { booleanAttribute, computed, Directive, input } from "@angular/core";
import { badge, badgeStrong, compactBadge, tint } from "@acme/styles";
import { cx, setVar } from "dx-styles";

/** A directive that sets custom properties of the styling package with an object `[style]` binding. */
@Directive({
  selector: "[acmeBadge]",
  host: { "[class]": "classes()", "[style]": "vars()" },
})
export class AcmeBadge {
  readonly strong = input(false, { transform: booleanAttribute });
  readonly compact = input(false, { transform: booleanAttribute });
  readonly color = input<string>();
  protected readonly classes = computed(() =>
    cx(badge, this.strong() && badgeStrong),
  );
  protected readonly vars = computed(() => {
    const color = this.color();
    return {
      ...(color === undefined ? null : setVar(tint, color)),
      ...(this.compact() ? compactBadge : null),
    };
  });
}
