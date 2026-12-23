import { Component, computed, input } from "@angular/core";
import { button } from "@acme/styles";

/** A component whose host carries the classes of the styling package's recipe. */
@Component({
  selector: "acme-button",
  template: "<ng-content />",
  host: { "[class]": "classes()" },
})
export class AcmeButton {
  readonly tone = input<"primary" | "neutral">("primary");
  readonly size = input<"sm" | "md">("md");
  protected readonly classes = computed(() =>
    button({ tone: this.tone(), size: this.size() }),
  );
}
