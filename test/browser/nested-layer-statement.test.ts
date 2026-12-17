import { describe, expect, test } from "vitest";

import { colorOf } from "./render";

const blue = "rgb(0, 0, 255)";
const green = "rgb(0, 128, 0)";
const body = '<div class="a b">b</div>';

// Layer `ly` holds blue, layer `lx` green, and the blocks come in the order ly, lx. Blue wins only
// when a statement has declared lx before ly.
describe("a layer statement nested in a style rule does not order layers", () => {
  test("a statement inside .a is ignored: lx, declared later by its block, wins", () => {
    expect(
      colorOf(
        ".a{@layer lx, ly;}@layer ly{.b{color:rgb(0,0,255)}}@layer lx{.b{color:rgb(0,128,0)}}",
        body,
        ".b",
      ),
    ).toBe(green);
  });

  test("the same statement at the top level orders lx before ly", () => {
    expect(
      colorOf(
        "@layer lx, ly;@layer ly{.b{color:rgb(0,0,255)}}@layer lx{.b{color:rgb(0,128,0)}}",
        body,
        ".b",
      ),
    ).toBe(blue);
  });

  test("without a statement the layer declared later wins", () => {
    expect(
      colorOf(
        "@layer ly{.b{color:rgb(0,0,255)}}@layer lx{.b{color:rgb(0,128,0)}}",
        body,
        ".b",
      ),
    ).toBe(green);
  });
});

describe("layer blocks nested in style rules", () => {
  test("a nested statement followed by a nested block in the same rule keeps the block", () => {
    expect(
      colorOf(
        ".a{@layer lx, ly;@layer ly{color:rgb(0,0,255)}}",
        '<div class="a">a</div>',
        ".a",
      ),
    ).toBe(blue);
  });

  test("a top-level statement orders blocks nested in style rules", () => {
    expect(
      colorOf(
        "@layer lx, ly;.b{@layer lx, ly;@layer ly{color:rgb(0,0,255)}}.b{@layer lx, ly;@layer lx{color:rgb(0,128,0)}}",
        '<div class="b">b</div>',
        ".b",
      ),
    ).toBe(blue);
  });

  test("without the top-level statement the nested statements do not order them", () => {
    expect(
      colorOf(
        ".b{@layer lx, ly;@layer ly{color:rgb(0,0,255)}}.b{@layer lx, ly;@layer lx{color:rgb(0,128,0)}}",
        '<div class="b">b</div>',
        ".b",
      ),
    ).toBe(green);
  });
});
