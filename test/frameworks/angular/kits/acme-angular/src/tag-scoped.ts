import { Component } from "@angular/core";
import { tag } from "@acme/styles/modules/tag";

/**
 * A mistake, kept to show its result: under the default encapsulation Angular scopes the selector
 * to the component's template, so the class on the host matches no rule.
 */
@Component({
  selector: "acme-tag-scoped",
  template: "<ng-content />",
  styleUrl:
    "../node_modules/@acme/styles/dist/modules/tag.styles.wyw-in-js.css",
  host: { "[class]": "tag" },
})
export class AcmeTagScoped {
  protected readonly tag = tag;
}
