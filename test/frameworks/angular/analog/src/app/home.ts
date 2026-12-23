import { Component } from "@angular/core";

import { Card } from "./card";
import { cardInternals, cardVars } from "./card-vars";
import { UiButton } from "./ui/button";

@Component({
  selector: "app-home",
  imports: [Card, UiButton],
  template: `
    <app-card id="card" [emphasized]="true">
      <button id="button" uiButton>Save</button>
      <button id="variants" uiButton variant="outline" size="sm">Save</button>
      <button id="square" class="square" uiButton>Save</button>
    </app-card>
    <!-- The application's contracts as its build has them. -->
    <output id="contracts">{{ contracts }}</output>
  `,
})
export class Home {
  protected readonly contracts = JSON.stringify({ cardInternals, cardVars });
}
