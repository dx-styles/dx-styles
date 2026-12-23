import { Component } from "@angular/core";
import { tag } from "@acme/styles/modules/tag";

/**
 * A mistake, kept to show its result: under the default encapsulation Angular scopes the selector
 * to the component's template, so the class has its style there and none on the host.
 */
@Component({
  selector: "acme-tag-scoped",
  template: `<span [class]="tag"><ng-content /></span>`,
  styleUrl:
    "../node_modules/@acme/styles/dist/modules/tag.styles.wyw-in-js.css",
  host: { "[class]": "tag" },
})
export class AcmeTagScoped {
  protected readonly tag = tag;
}
