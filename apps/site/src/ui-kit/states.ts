import { tokens } from "../theme/contract";
import { type Choice, type Demo, styleOf } from "./demo";

const attribute = ({ form, open }: Choice): string => {
  switch (form) {
    case "value":
      return ` data-state="${open ? "open" : "closed"}"`;
    case "presence":
      return open ? ' data-open="true"' : "";
    default:
      return ` data-open="${open}"`;
  }
};

const applicationCss = ({ form }: Choice): string =>
  `.acme-select${form === "value" ? '[data-state="open"]' : "[data-open]"} {
  background: black;
  color: white;
}`;

export const states: Demo = {
  legend: "The component writes",
  controls: [
    { name: "form", value: "raw", label: "data-open={open}", code: true, checked: true },
    { name: "form", value: "presence", label: "data-open={open || undefined}", code: true },
    {
      name: "form",
      value: "value",
      label: 'data-state={open ? "open" : "closed"}',
      code: true,
    },
    { name: "open", label: "The select is open" },
  ],
  page: (choice) => `<style>
.acme-select { width: 260px; max-width: 100%; padding: 10px 14px; border: 2px solid #111; background: white; color: #111; font: inherit; text-align: start; }
.popup { max-width: 260px; margin-top: 6px; padding: 6px; border: 2px solid ${tokens.color.blue}; background: white; }
.popup div { padding: 7px 10px; }
${applicationCss(choice)}
</style>
<button type="button" class="acme-select"${attribute(choice)}>Medium</button>
${choice.open ? '<div class="popup"><div>Small</div><div>Medium</div><div>Large</div></div>' : ""}`,
  sheets: (choice) => [
    {
      code: `<!-- in the page -->
<button class="acme-select"${attribute(choice)}>

/* app.css */
${applicationCss(choice)}`,
    },
  ],
  look: (root, { open }) => {
    const looksOpen = styleOf(root, ".acme-select").backgroundColor === "rgb(0, 0, 0)";
    if (looksOpen === open) {
      const state = open ? "open" : "closed";
      return { result: "right", message: `The select is ${state}, and it looks ${state}.` };
    }
    return {
      result: "wrong",
      message:
        "The select is closed, and it looks open. The attribute is there, with the text “false”.",
    };
  },
};
