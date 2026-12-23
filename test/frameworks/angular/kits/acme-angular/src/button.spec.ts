import { Component } from "@angular/core";
import { TestBed } from "@angular/core/testing";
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
  it("the button's host has the style of the size and the tone it is given", () => {
    const page = TestBed.createComponent(Page);
    page.detectChanges();
    const button = (page.nativeElement as HTMLElement).querySelector(
      "acme-button",
    )!;

    expect(resolveStyle(button.className)).toMatchObject({
      display: "inline-flex",
      padding: "2px 8px",
      backgroundColor: "rgb(229, 231, 235)",
    });
  });
});
