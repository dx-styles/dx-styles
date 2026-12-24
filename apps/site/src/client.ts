// The script of every page. The pages are static HTML: this file brings their
// CSS, the theme switch, copy buttons and the marker in the table of contents,
// and loads React only where the page has an interactive part.
import "./styles/base.css";
import "./theme/tokens";
import "./theme/modes";
import "./separation/tokens";
import "./separation/application.css";

import { copyButton } from "./styles/prose.styles";

// The markup of the static components is not in this bundle, so their styles are
// named here.
import.meta.glob(["./**/*.styles.ts", "./separation/themes.ts"], { eager: true });

const switchTheme = (): void => {
  const root = document.documentElement;
  const dark =
    root.dataset.theme === undefined
      ? matchMedia("(prefers-color-scheme: dark)").matches
      : root.dataset.theme === "dark";
  root.dataset.theme = dark ? "light" : "dark";
  try {
    localStorage.setItem("site-theme", root.dataset.theme);
  } catch {
    // Without storage the choice holds for this page only.
  }
};

document.querySelector("[data-theme-switch]")?.addEventListener("click", switchTheme);

const addCopyButton = (block: Element): void => {
  const button = document.createElement("button");
  button.type = "button";
  button.className = copyButton;
  button.textContent = "Copy";
  button.addEventListener("click", () => {
    navigator.clipboard.writeText(block.querySelector("code")?.textContent ?? "").then(
      () => {
        button.textContent = "Copied";
        setTimeout(() => {
          button.textContent = "Copy";
        }, 1600);
      },
      () => {
        button.textContent = "Select and copy";
      },
    );
  });
  block.append(button);
};

document.querySelectorAll(".code").forEach(addCopyButton);

// The list of guides is longer than most windows and scrolls on its own.
const guides = document.querySelector("[data-guides]");
const currentGuide = guides?.querySelector<HTMLElement>('[aria-current="page"]');
if (guides && currentGuide) {
  guides.scrollTop = currentGuide.offsetTop - guides.clientHeight / 2;
}

const markCurrentSection = (toc: Element): void => {
  const links = new Map(
    [...toc.querySelectorAll("a")].map((link) => [decodeURIComponent(link.hash.slice(1)), link]),
  );
  const headings = [...links.keys()].flatMap((id) => document.getElementById(id) ?? []);
  const update = (): void => {
    const passed = headings.filter((heading) => heading.getBoundingClientRect().top < 140);
    const current = (passed.at(-1) ?? headings[0])?.id;
    for (const [id, link] of links) {
      if (id === current) {
        link.setAttribute("aria-current", "location");
      } else {
        link.removeAttribute("aria-current");
      }
    }
  };
  document.addEventListener("scroll", update, { passive: true });
  update();
};

document.querySelectorAll("[data-toc]").forEach(markCurrentSection);

if (document.querySelector("[data-island]")) {
  void import("./islands");
}

if (document.querySelector("[data-demo]")) {
  void import("./ui-kit/run").then(({ run }) => run(document));
}
