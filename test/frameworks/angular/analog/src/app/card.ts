import { Component, computed, input } from "@angular/core";
import { css, cx } from "dx-styles";

import { cardInternals } from "./card-vars";

const card = css({
  display: "grid",
  padding: cardInternals.padding,
  borderRadius: cardInternals.radius,
});

const emphasis = css({ outline: "3px solid rgb(185, 28, 28)" });

/** A component that has its styles in its own module. */
@Component({
  selector: "app-card",
  template: `<section [class]="classes()"><ng-content /></section>`,
})
export class Card {
  readonly emphasized = input(false);
  protected readonly classes = computed(() =>
    cx(card, this.emphasized() && emphasis),
  );
}
