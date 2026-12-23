import { Component, ViewEncapsulation } from "@angular/core";
import { tag } from "@acme/styles/modules/tag";

/**
 * A component that carries the CSS of one style module. `styleUrl` takes a path relative to this
 * file, never a package name, and the class needs `ViewEncapsulation.None` to match on the host.
 */
@Component({
  selector: "acme-tag",
  template: "<ng-content />",
  styleUrl:
    "../node_modules/@acme/styles/dist/modules/tag.styles.wyw-in-js.css",
  encapsulation: ViewEncapsulation.None,
  host: { "[class]": "tag" },
})
export class AcmeTag {
  protected readonly tag = tag;
}
