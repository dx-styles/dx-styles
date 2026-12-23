import { Component } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { tint } from "@acme/styles";
import { varName } from "dx-styles";
import { resolveStyle } from "dx-styles/test-support";

import { AcmeBadge } from "./badge";
import { AcmeButton } from "./button";

@Component({
  imports: [AcmeBadge, AcmeButton],
  template: `
    <acme-button size="sm" tone="neutral">Save</acme-button>
    <span acmeBadge strong color="rgb(220, 38, 38)">New</span>
  `,
})
class Page {}

// `tsconfig.spec.json` maps `@acme/styles` to its sources and `dx-styles` to its test support, so
// the styles need no build. It maps `dx-styles/test-support` too: `resolveStyle` knows the styles of
// its own copy of the module only.
describe("the kit's components over the sources of the styling package", () => {
  let page: HTMLElement;

  beforeEach(() => {
    const fixture = TestBed.createComponent(Page);
    fixture.detectChanges();
    page = fixture.nativeElement as HTMLElement;
  });

  it("the button's host has the style of the size and the tone it is given", () => {
    const button = page.querySelector("acme-button")!;
    expect(resolveStyle(button.className)).toMatchObject({
      display: "inline-flex",
      padding: "2px 8px",
      backgroundColor: "rgb(229, 231, 235)",
    });
  });

  it("the badge has its style and sets the custom property that the style reads", () => {
    const badge = page.querySelector("span")!;
    expect(resolveStyle(badge.className)).toMatchObject({
      border: "2px solid",
      backgroundColor: tint,
    });
    expect(badge.style.getPropertyValue(varName(tint))).toBe(
      "rgb(220, 38, 38)",
    );
  });
});
