import { cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, describe, expect, test } from "bun:test";

import { accent } from "../theme/contract";
import { inks } from "../theme/inks";
import { select } from "./parts";
import { Separation } from "./Separation";

const accentOfPage = (): string =>
  document.documentElement.style.getPropertyValue(accent.base.slice("var(".length, -1));

describe("the picture of the layers", () => {
  afterEach(() => {
    cleanup();
    document.documentElement.removeAttribute("style");
  });

  test("a picked theme colors the page until the picture is gone", () => {
    const { getByRole, unmount } = render(<Separation />);
    expect(accentOfPage()).toBe("");

    fireEvent.click(getByRole("option", { name: "Leaf" }));
    expect(getByRole("combobox").textContent).toBe("Leaf");
    expect(accentOfPage()).toBe(inks.leaf.accent.base);

    unmount();
    expect(accentOfPage()).toBe("");
  });

  test("without the components layer an option keeps only its public class", () => {
    const { getByLabelText, getByRole } = render(<Separation />);
    const option = (): string => getByRole("option", { name: "Leaf" }).className;
    expect(option().split(" ")).toContain(select.option.className);
    expect(option()).not.toBe(select.option.className);

    fireEvent.click(getByLabelText("components"));
    expect(option()).toBe(select.option.className);
  });

  test("the arrow keys move through the themes, and Escape closes the list", () => {
    const { getByRole } = render(<Separation />);
    const box = getByRole("combobox");

    fireEvent.keyDown(box, { key: "End" });
    fireEvent.keyDown(box, { key: "ArrowUp" });
    expect(box.textContent).toBe("Iris");
    const active = box.getAttribute("aria-activedescendant");
    expect(getByRole("option", { name: "Iris" }).id).toBe(String(active));

    fireEvent.keyDown(box, { key: "Escape" });
    expect(box.getAttribute("aria-expanded")).toBe("false");
    expect(box.hasAttribute("aria-activedescendant")).toBe(false);
  });
});
