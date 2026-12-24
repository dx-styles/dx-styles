import { tokens } from "../theme/contract";
import { type Choice, type Demo, type Sheet, styleOf } from "./demo";

const rule = (selector: string, value: string): string =>
  `${selector} {\n  background: ${value};\n}`;

const kitCss = ({ short, layer }: Choice): string => {
  const css = rule(`.acme-select__popup${short ? "" : '[data-size="md"]'}`, "white");
  return layer ? `@layer acme {\n${css.replace(/^/gm, "  ")}\n}` : css;
};

const sheets = (choice: Choice): readonly Sheet[] => {
  const kit = {
    owner: "acme.css, the kit",
    ink: tokens.color.blue,
    code: kitCss(choice),
    contested: "background: white;",
  };
  const application = {
    owner: "app.css, the application",
    ink: tokens.color.text,
    code: rule(".my-popup", "black"),
    contested: "background: black;",
  };
  return (choice.last ? [application, kit] : [kit, application]).map(
    ({ owner, ink, ...sheet }, index) => ({
      ...sheet,
      caption: { text: `${index + 1}. ${owner}`, ink },
    }),
  );
};

const message = ({ short, last, layer }: Choice): string => {
  if (layer) {
    return "The popup is black, and it stays black whatever you do with the other two boxes.";
  }
  if (!short) {
    return last
      ? "Still white. A more specific selector wins in any order of the files."
      : "The popup is white. The kit’s selector has two conditions, and the application’s has one.";
  }
  return last
    ? "White again. The selectors weigh the same, and the kit’s file loads last."
    : "The popup is black, but only because the application’s file loads last. Now load the kit’s file last.";
};

export const oneLayer: Demo = {
  intro: "Try to make the popup black without touching the application:",
  legend: "Make the popup black",
  controls: [
    { name: "short", label: "Shorten the kit’s selector" },
    { name: "last", label: "Load the kit’s file last" },
    { name: "layer", label: "Put the kit’s CSS in a layer" },
  ],
  page: (choice) => `<style>
.trigger { display: flex; justify-content: space-between; max-width: 260px; padding: 10px 14px; border: 2px solid ${tokens.color.text}; color: ${tokens.color.text}; }
.popup { max-width: 260px; margin-top: 6px; padding: 6px; border: 2px solid ${tokens.color.blue}; }
.popup[data-dark] { color: white; }
.popup div { padding: 7px 10px; }
.popup div[data-on] { outline: 2px solid currentColor; outline-offset: -4px; }
</style>
${sheets(choice)
  .map(({ code }) => `<style>${code}</style>`)
  .join("\n")}
<div class="trigger"><span>Medium</span><span aria-hidden="true">▾</span></div>
<div class="popup acme-select__popup my-popup" data-size="md"><div>Small</div><div data-on>Medium</div><div>Large</div></div>`,
  sheets,
  look: (root, choice) => {
    const black = styleOf(root, ".popup").backgroundColor === "rgb(0, 0, 0)";
    // Whoever wins, the names in the popup stay readable.
    root.querySelector(".popup")?.toggleAttribute("data-dark", black);
    return {
      result: black ? "black" : "white",
      message: message(choice),
      loser: black === choice.last ? 1 : 0,
    };
  },
};
