import { type Choice, type Demo, styleOf } from "./demo";

const kitCss = ({ fallback }: Choice): string => `.acme-select__popup {
  background: white;
  background: var(--acme-surface${fallback ? ", white" : ""});
}`;

const themeClass = ({ theme }: Choice): string => (theme ? ' class="acme-light"' : "");

const seenIn = (background: string, { theme }: Choice): { result: string; message: string } => {
  if (background === "rgba(0, 0, 0, 0)") {
    return {
      result: "transparent",
      message: "The popup is transparent, although the first line says white.",
    };
  }
  return theme
    ? { result: "theme", message: "The popup has the color of the theme." }
    : { result: "default", message: "No theme, and the popup still works." };
};

export const defaults: Demo = {
  legend: "Change the page",
  controls: [
    { name: "theme", label: "The page has the class of the theme" },
    { name: "fallback", label: "The kit has defaults in its references" },
  ],
  page: (choice) => `<style>
.page { position: relative; min-height: 172px; padding: 12px; background: #e9e9e6; line-height: 1.6; }
.acme-select__popup { position: absolute; inset: 22px auto auto 34px; width: 190px; padding: 6px; border: 2px solid #111; }
.acme-select__popup div { padding: 7px 10px; font-weight: 650; }
.acme-light { --acme-surface: #fff8d6; }
${kitCss(choice)}
</style>
<div${themeClass(choice)}><div class="page">Text of the page that stands behind the popup. It goes on for a few lines, so that you can see whether anything shows through where it should not.<div class="acme-select__popup"><div>Small</div><div>Medium</div><div>Large</div></div></div></div>`,
  sheets: (choice) => [
    {
      code: `/* acme.css */
${kitCss(choice)}

<!-- the page -->
<div${themeClass(choice)}>`,
    },
  ],
  look: (root, choice) => seenIn(styleOf(root, ".acme-select__popup").backgroundColor, choice),
};
