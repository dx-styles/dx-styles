import { tokens } from "../theme/contract";
import type { Choice, Demo } from "./demo";

const applicationCss = ({ sets }: Choice): string => {
  switch (sets) {
    case "property":
      return ".acme-button { background: teal; }";
    case "variable":
      return ".acme-button { --acme-button-bg: teal; }";
    default:
      return "";
  }
};

const row = (name: string, attributes: string): string =>
  `<div class="row"><button type="button" ${attributes}>Save</button><span>${name}</span></div>`;

export const variables: Demo = {
  legend: "The application sets",
  controls: [
    { name: "sets", value: "none", label: "nothing" },
    { name: "sets", value: "property", label: "the property", checked: true },
    { name: "sets", value: "variable", label: "the variable" },
  ],
  page: (choice) => `<style>
.row { display: flex; align-items: center; gap: 14px; margin-bottom: 12px; color: ${tokens.color.text}; }
.acme-button { width: 130px; padding: 10px 14px; border: 0; color: white; font: inherit; }
.acme-button:disabled { color: #666; }
@layer acme {
  .acme-button { background: var(--acme-button-bg, #0b5fff); }
  .acme-button:is(:hover, .hover) { background: color-mix(in oklab, var(--acme-button-bg, #0b5fff), black 30%); }
  .acme-button:disabled { background: #ddd; }
}
${applicationCss(choice)}
</style>
${row("Normal", 'class="acme-button"')}
${row("Hover", 'class="acme-button hover"')}
${row("Disabled", 'class="acme-button" disabled')}`,
  sheets: (choice) => [{ code: `/* app.css */\n${applicationCss(choice) || "/* empty */"}` }],
  look: (root, { sets }) => {
    const colors = new Set(
      [...root.querySelectorAll("button")].map(
        (button) => getComputedStyle(button).backgroundColor,
      ),
    );
    if (colors.size === 1) {
      return {
        result: "one color",
        message:
          "Three states, one color. Hover does nothing, and the disabled button is hard to read.",
      };
    }
    return {
      result: `${colors.size} colors`,
      message:
        sets === "none"
          ? "The kit’s own colors: each state has its own."
          : "Teal, a darker teal for hover, and the disabled button is still gray.",
    };
  },
};
