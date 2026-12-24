import { tokens } from "../theme/contract";
import { type Choice, type Demo, styleOf } from "./demo";

const themeCss = ({ text }: Choice): string => `.acme-dark {
  --acme-surface: #1b1b1b;
  --acme-text: #f3f3f1;${
    text
      ? `
  color: var(--acme-text);
  background: var(--acme-surface);`
      : ""
  }
}`;

const popupClass = ({ popup }: Choice): string => `acme-select__popup${popup ? " acme-dark" : ""}`;

export const themes: Demo = {
  legend: "Change the kit",
  controls: [
    { name: "text", label: "The theme sets text and background" },
    { name: "popup", label: "The popup has the class of the theme" },
  ],
  page: (choice) => `<style>
.page { --acme-surface: #ffffff; --acme-text: #111111; padding: 12px; background: #e9e9e6; color: var(--acme-text); }
.section { margin-top: 8px; padding: 12px; }
.card { padding: 12px; background: var(--acme-surface); }
.acme-select__popup { width: 170px; margin: 6px 0 0 24px; padding: 6px; border: 2px solid ${tokens.color.blue}; background: var(--acme-surface); color: var(--acme-text); }
.acme-select__popup div { padding: 5px 10px; }
${themeCss(choice)}
</style>
<div class="page">A light page<div class="section acme-dark"><div class="card">A card in a dark section, with a select</div></div><div class="${popupClass(choice)}"><div>Small</div><div>Medium</div></div></div>`,
  sheets: (choice) => [
    {
      code: `/* acme.css */
${themeCss(choice)}

<!-- the portal, at the end of body -->
<div class="${popupClass(choice)}">`,
    },
  ],
  look: (root) => {
    const readable = styleOf(root, ".card").color === "rgb(243, 243, 241)";
    const dark = styleOf(root, ".acme-select__popup").backgroundColor === "rgb(27, 27, 27)";
    return {
      result: `${readable ? "readable" : "unreadable"} card, ${dark ? "dark" : "light"} popup`,
      message: `${readable ? "The card is readable" : "The card is black on black"}, and its popup is ${dark ? "dark too." : "light."}`,
    };
  },
};
