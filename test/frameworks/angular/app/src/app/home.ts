import { Component } from "@angular/core";

import { Kits } from "./kits";

@Component({
  selector: "app-home",
  imports: [Kits],
  template: `<h1>Home</h1>
    <app-kits />`,
})
export class Home {}
