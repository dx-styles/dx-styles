import type { Choice, Demo } from "./demo";

const OLD_PART = "acme-select__item-indicator";

// The next version renames the part. A build with a type error does not reach the page, which keeps
// the kit that it has.
const isStopped = ({ names, update }: Choice): boolean => names === "import" && update === true;

const item = (part: string, name: string, mark = ""): string =>
  `<div class="item"><span class="mark ${part}">${mark}</span><span>${name}</span></div>`;

const SOURCES: Partial<Record<string, string>> = {
  text: `css({
  ":global()": { ".${OLD_PART}": { color: "crimson" } },
});`,
  import: `import { select } from "acme";

css({
  ":global()": { [select.itemIndicator.selector]: { color: "crimson" } },
});`,
};

export const exportedNames: Demo = {
  legend: "The application",
  controls: [
    { name: "names", value: "text", label: "copies the name as text", checked: true },
    { name: "names", value: "import", label: "imports it from the kit" },
    { name: "update", label: "Install the kit’s next version" },
  ],
  page: (choice) => {
    const part = choice.update && !isStopped(choice) ? "acme-select__check-mark" : OLD_PART;
    return `<style>
.popup { max-width: 260px; padding: 6px; border: 2px solid #111; background: white; }
.item { display: flex; gap: 8px; padding: 7px 10px; }
.mark { width: 1.2em; font-weight: 800; }
.${OLD_PART} { color: crimson; }
</style>
<div class="popup">${item(part, "Small") + item(part, "Medium", "✓") + item(part, "Large")}</div>`;
  },
  sheets: (choice) => [
    {
      code: `// app.ts
${SOURCES[String(choice.names)]}

// tsc
${
  isStopped(choice)
    ? `error TS2339: Property 'itemIndicator' does not exist
on type 'Block<"acme-select", …>'.`
    : "no errors"
}`,
    },
  ],
  look: (root, choice) => {
    const found = [...root.querySelectorAll(".mark")].some(
      (mark) => mark.textContent !== "" && getComputedStyle(mark).color === "rgb(220, 20, 60)",
    );
    if (!found) {
      return { result: "lost", message: "The color is gone, and nothing reported it." };
    }
    return isStopped(choice)
      ? {
          result: "stopped",
          message:
            "The compiler stops the update and names the line to fix. The page keeps its color.",
        }
      : {
          result: "found",
          message: "The check mark is crimson. Now install the next version.",
        };
  },
};
