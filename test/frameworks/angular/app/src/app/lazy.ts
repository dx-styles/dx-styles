import { Component } from "@angular/core";
import { AcmeTag } from "@acme/angular";

import { Kits } from "./kits";

@Component({
  selector: "app-lazy",
  imports: [AcmeTag, Kits],
  template: `<h1>Lazy</h1>
    <app-kits /><acme-tag id="tag">Tag</acme-tag>`,
})
export class Lazy {}
