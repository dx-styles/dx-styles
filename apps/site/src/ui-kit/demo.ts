// The live examples of the guides under "Style a UI kit". Each one is a small
// page of a kit and an application. The page stands in a shadow root with real
// style sheets, and what the example says about it is read from the browser.

/** What the controls of an example are set to: the value of a radio, `true` for a checked box. */
export type Choice = Readonly<Record<string, string | boolean | undefined>>;

export interface Control {
  readonly name: string;
  /** A control with a value is a radio button, one without is a checkbox. */
  readonly value?: string;
  readonly label: string;
  /** Shows the label as code. */
  readonly code?: true;
  readonly checked?: boolean;
}

export interface Sheet {
  readonly code: string;
  /** A name over the code, with the ink of its owner. */
  readonly caption?: { readonly text: string; readonly ink: string };
  /** The declaration of this sheet that another sheet can beat. */
  readonly contested?: string;
  /** Lines that begin with "+" or "-" are marked as added and removed. */
  readonly diff?: true;
}

export interface Seen {
  /** One word for what the browser made of the page. */
  readonly result: string;
  readonly message: string;
  /** The index of the sheet whose contested declaration lost. */
  readonly loser?: number;
}

export interface Demo {
  /** A sentence before the example, which means nothing without it. */
  readonly intro?: string;
  readonly legend: string;
  readonly controls: readonly Control[];
  /** The HTML of the page, with its styles. An example without a picture has none. */
  readonly page?: (choice: Choice) => string;
  readonly sheets: (choice: Choice) => readonly Sheet[];
  readonly look: (root: ParentNode, choice: Choice) => Seen;
}

/** Reads the controls. A radio button that is not picked says nothing. */
export const choiceOf = (
  controls: readonly Pick<Control, "name" | "value" | "checked">[],
): Choice =>
  Object.fromEntries(
    controls
      .filter(({ value, checked }) => value === undefined || checked)
      .map(({ name, value, checked }) => [name, value ?? checked === true]),
  );

const PAGE_STYLE = `<style>
:host { display: block; font: 500 16px/1.4 var(--site-font-sans); color: #111; }
* { box-sizing: border-box; }
</style>`;

/** The content of the shadow root. */
export const pageHtml = (demo: Demo, choice: Choice): string | undefined =>
  demo.page && `${PAGE_STYLE}\n${demo.page(choice)}`;

export const styleOf = (root: ParentNode, selector: string): CSSStyleDeclaration => {
  const element = root.querySelector(selector);
  if (element === null) {
    throw new Error(`the example has no ${selector}`);
  }
  return getComputedStyle(element);
};
