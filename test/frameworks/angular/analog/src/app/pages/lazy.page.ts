import { Component } from "@angular/core";
import { css } from "dx-styles";

const panel = css({ padding: "24px" });

@Component({
  selector: "app-lazy",
  template: `<section id="panel" [class]="panel">Lazy</section>`,
})
export default class Lazy {
  protected readonly panel = panel;
}
