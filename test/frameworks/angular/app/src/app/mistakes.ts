import { Component } from "@angular/core";
import { AcmeButton, AcmeTagScoped } from "@acme/angular";
import { note } from "@acme/styles/modules/note";
import { css } from "dx-styles";

const own = css({ padding: "5px 12px" });

/** Elements that carry the kit's classes and stay without its styles; the test says why. */
@Component({
  selector: "app-mistakes",
  imports: [AcmeButton, AcmeTagScoped],
  template: `
    <h1>Mistakes</h1>
    <!-- The CSS of the class is only imported by the package's JavaScript. -->
    <p id="note" [class]="note">Note</p>
    <!-- The Angular CLI runs no WyW, so no CSS has the class. -->
    <p id="own" [class]="own">Own</p>
    <!-- The class is on the host of a component with the default encapsulation. -->
    <acme-tag-scoped id="tag-scoped">Tag</acme-tag-scoped>
    <!-- The server renderer writes the name as --acme-color-onbrand. -->
    <acme-button id="capital" [style.--acme-color-onBrand]="'rgb(253, 224, 71)'"
      >Save</acme-button
    >
  `,
})
export class Mistakes {
  protected readonly note = note;
  protected readonly own = own;
}
