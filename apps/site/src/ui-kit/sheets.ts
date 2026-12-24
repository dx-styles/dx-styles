import type { Sheet } from "./demo";
import { demoFrame } from "./DemoFrame.styles";

const escape = (text: string): string =>
  text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll('"', "&quot;");

const codeHtml = ({ code, contested, diff }: Sheet, lost: boolean): string => {
  if (diff) {
    const { added, removed } = demoFrame();
    const classes: Partial<Record<string, string>> = { "+": added, "-": removed };
    return code
      .split("\n")
      .map((line) => {
        const className = classes[line.charAt(0)];
        return className ? `<span class="${className}">${escape(line)}</span>` : escape(line);
      })
      .join("\n");
  }
  if (contested === undefined || !lost) {
    return escape(code);
  }
  return code
    .split(contested)
    .map(escape)
    .join(`<del>${escape(contested)}</del>`);
};

/** The code under an example. The page builder and the browser both write it. */
export const sheetsHtml = (sheets: readonly Sheet[], loser?: number): string => {
  const classes = demoFrame();
  return sheets
    .map((sheet, index) => {
      const caption = sheet.caption
        ? `<p class="${classes.caption}"><span class="${classes.ink}" style="background:${sheet.caption.ink}"></span>${escape(sheet.caption.text)}</p>`
        : "";
      return `<div>${caption}<pre class="${classes.sheet}" tabindex="0"><code class="${classes.sheetCode}">${codeHtml(sheet, index === loser)}</code></pre></div>`;
    })
    .join("");
};
