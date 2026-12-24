import type { Choice, Demo } from "./demo";

const SELECTORS: Partial<Record<string, string>> = {
  tree: ".popup > div:nth-child(2) > span:first-child",
  generated: ".indicator_h7k2p",
  public: ".acme-select__item-indicator",
};

const generatedClass = ({ next }: Choice): string => (next ? "indicator_q9x4w" : "indicator_h7k2p");

const applicationCss = ({ by }: Choice): string =>
  `${SELECTORS[String(by)]} {\n  color: crimson;\n}`;

const item = (choice: Choice, name: string, mark = ""): string =>
  `<div class="item"><span class="mark acme-select__item-indicator ${generatedClass(choice)}">${mark}</span><span>${name}</span></div>`;

const message = ({ by, next }: Choice, found: boolean): string => {
  if (found) {
    return next
      ? "The color survives the release."
      : "The check mark is crimson. Now release the next version.";
  }
  return by === "tree"
    ? "The color is gone. The new wrapper changed the path."
    : "The color is gone. The styles moved to another file, and the generated class changed.";
};

export const publicNames: Demo = {
  legend: "The application finds the check mark by",
  controls: [
    { name: "by", value: "tree", label: "its place in the markup", checked: true },
    { name: "by", value: "generated", label: "its generated class" },
    { name: "by", value: "public", label: "its public class" },
    { name: "next", label: "Release the kit’s next version" },
  ],
  page: (choice) => {
    const items = item(choice, "Small") + item(choice, "Medium", "✓") + item(choice, "Large");
    return `<style>
.popup { max-width: 260px; padding: 6px; border: 2px solid #111; background: white; }
.item { display: flex; gap: 8px; padding: 7px 10px; }
.mark { width: 1.2em; font-weight: 800; }
${applicationCss(choice)}
</style>
<div class="popup">${choice.next ? `<div class="scroll">${items}</div>` : items}</div>`;
  },
  sheets: (choice) => {
    const mark = `<span class="acme-select__item-indicator ${generatedClass(choice)}">✓</span>`;
    return [
      {
        code: `/* app.css */
${applicationCss(choice)}

<!-- the kit, version ${choice.next ? "1.1" : "1.0"} -->
${choice.next ? `<div class="scroll">\n  ${mark}\n</div>` : mark}`,
      },
    ];
  },
  look: (root, choice) => {
    const found = [...root.querySelectorAll(".mark")].some(
      (mark) => mark.textContent !== "" && getComputedStyle(mark).color === "rgb(220, 20, 60)",
    );
    return { result: found ? "found" : "lost", message: message(choice, found) };
  },
};
