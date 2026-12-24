import { Component } from "@angular/core";
import { AcmeBadge, AcmeButton } from "@acme/angular";
import { badgeInternals, badgeVars, darkTheme, dimTheme } from "@acme/styles";
import { northwindTheme, pill } from "@northwind/styles";
import { appTheme } from "app-theme";

/** The elements that both routes show; the test names the rule that wins on each of them. */
@Component({
  selector: "app-kits",
  imports: [AcmeBadge, AcmeButton],
  template: `
    <acme-button id="button">Save</acme-button>
    <acme-button id="variants" size="sm" tone="neutral">Save</acme-button>
    <acme-button id="pill" [class]="pill">Save</acme-button>
    <acme-button id="square" class="square" [class]="pill">Save</acme-button>
    <div id="hidden" class="toolbar" data-acme-hidden></div>

    <span id="badge" acmeBadge>New</span>
    <span id="badge-color" acmeBadge strong color="rgb(220, 38, 38)">New</span>
    <span id="badge-compact" acmeBadge compact>New</span>
    <!-- The kit's contracts as this build has them. -->
    <output id="contracts">{{ contracts }}</output>

    <div [class]="darkTheme">
      <acme-button id="dark">Save</acme-button>
      <div [class]="[darkTheme, northwindTheme]">
        <acme-button id="northwind">Save</acme-button>
      </div>
      <div [class]="[darkTheme, northwindTheme, appTheme]">
        <acme-button id="app-theme">Save</acme-button>
      </div>
      <div id="dim" [class]="dimTheme">
        <acme-button id="dim-button">Save</acme-button>
      </div>
    </div>

    <acme-button id="bound" [style.--acme-color-brand]="'rgb(190, 24, 93)'"
      >Save</acme-button
    >
    <acme-button
      id="bound-global"
      [style.--global--acme-color-brand]="'rgb(190, 24, 93)'"
      >Save</acme-button
    >
  `,
})
export class Kits {
  protected readonly appTheme = appTheme;
  protected readonly contracts = JSON.stringify({ badgeInternals, badgeVars });
  protected readonly darkTheme = darkTheme;
  protected readonly dimTheme = dimTheme;
  protected readonly northwindTheme = northwindTheme;
  protected readonly pill = pill;
}
