import { type Choice, choiceOf, type Demo, pageHtml } from "./demo";
import { demos } from "./demos";
import { sheetsHtml } from "./sheets";

const choiceIn = (frame: Element): Choice =>
  choiceOf(
    [...frame.querySelectorAll("input")].map(({ name, type, value, checked }) => ({
      name,
      value: type === "radio" ? value : undefined,
      checked,
    })),
  );

/** Shows what the controls say, and says what the browser made of it. */
const update = (frame: HTMLElement, demo: Demo): void => {
  const choice = choiceIn(frame);
  const host = frame.querySelector("[data-page]");
  const root = host && (host.shadowRoot ?? host.attachShadow({ mode: "open" }));
  if (root) {
    root.innerHTML = pageHtml(demo, choice) ?? "";
  }
  const { result, message, loser } = demo.look(root ?? frame, choice);
  frame.dataset.result = result;
  frame.querySelector("output")!.textContent = message;
  frame.querySelector("[data-sheets]")!.innerHTML = sheetsHtml(demo.sheets(choice), loser);
};

/** Brings the examples of a page to life. */
export const run = (page: ParentNode): void => {
  for (const frame of page.querySelectorAll<HTMLElement>("[data-demo]")) {
    const demo = demos[frame.dataset.demo!];
    if (demo) {
      frame.addEventListener("change", () => update(frame, demo));
      update(frame, demo);
    }
  }
};
