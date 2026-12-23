import { JSDOM } from "jsdom";

/**
 * A window with the CSSOM that `checkCascade()` reads and nothing else: the rule classes, a
 * `matchMedia` and a `CSS.supports` that answer from two lists, and stylesheets as plain objects.
 * Each call makes its own classes, as each browser window does. The documents that a document of it
 * creates are jsdom's, whose elements match selectors.
 */
const { implementation } = new JSDOM().window.document;

export interface CssomLikeOptions {
  /** The media queries that match. */
  readonly media?: readonly string[];
  /** The `@supports` conditions that hold. */
  readonly supports?: readonly string[];
  /** Names that the window does not have, such as `CSSLayerBlockRule`, `matchMedia` or `CSS`. */
  readonly without?: readonly string[];
}

export interface SheetOptions {
  readonly disabled?: boolean;
  readonly href?: string;
  readonly media?: string;
}

export interface ImportOptions {
  readonly layer?: string;
  readonly media?: string;
  readonly sheet?: object;
  readonly supports?: string;
}

/** The properties of a rule's `style`, as an array-like object. */
type StyleNames = readonly string[];

export function cssomLike({
  media = [],
  supports = [],
  without = [],
}: CssomLikeOptions = {}) {
  class CSSRule {
    constructor(properties: object) {
      Object.assign(this, properties);
    }
  }
  class CSSContainerRule extends CSSRule {}
  class CSSImportRule extends CSSRule {}
  class CSSLayerBlockRule extends CSSRule {}
  class CSSLayerStatementRule extends CSSRule {}
  class CSSMediaRule extends CSSRule {}
  class CSSScopeRule extends CSSRule {}
  class CSSStyleRule extends CSSRule {}
  class CSSSupportsRule extends CSSRule {}

  const window: Record<string, unknown> = {
    CSS: { supports: (condition: string) => supports.includes(condition) },
    CSSContainerRule,
    CSSImportRule,
    CSSLayerBlockRule,
    CSSLayerStatementRule,
    CSSMediaRule,
    CSSScopeRule,
    CSSStyleRule,
    CSSSupportsRule,
    matchMedia: (query: string) => ({ matches: media.includes(query) }),
  };
  for (const name of without) {
    delete window[name];
  }

  return {
    window,
    /** A document with these stylesheets; `properties` adds members or takes them away. */
    document: (
      styleSheets: readonly object[],
      properties: object = {},
    ): Document =>
      ({
        defaultView: window,
        implementation,
        ownerDocument: null,
        styleSheets,
        ...properties,
      }) as unknown as Document,
    /** A shadow root of `document`, with these stylesheets. */
    shadowRoot: (
      styleSheets: readonly object[],
      properties: object = {},
    ): ShadowRoot =>
      ({
        ownerDocument: { defaultView: window, implementation },
        styleSheets,
        ...properties,
      }) as unknown as ShadowRoot,

    sheet: (
      cssRules: readonly object[],
      { disabled = false, href, media: mediaText = "" }: SheetOptions = {},
    ) => ({
      cssRules,
      disabled,
      href: href ?? null,
      media: { mediaText },
    }),
    unreadable: (href?: string) => ({
      get cssRules(): never {
        throw new Error("SecurityError");
      },
      disabled: false,
      href: href ?? null,
      media: { mediaText: "" },
    }),

    statement: (...nameList: string[]) =>
      new CSSLayerStatementRule({ nameList }),
    block: (name: string, ...cssRules: object[]) =>
      new CSSLayerBlockRule({ cssRules, name }),
    media: (mediaText: string, ...cssRules: object[]) =>
      new CSSMediaRule({
        conditionText: mediaText,
        cssRules,
        media: { mediaText },
      }),
    supports: (conditionText: string, ...cssRules: object[]) =>
      new CSSSupportsRule({ conditionText, cssRules }),
    container: (conditionText: string, ...cssRules: object[]) =>
      new CSSContainerRule({ conditionText, cssRules }),
    scope: (start: string, ...cssRules: object[]) =>
      new CSSScopeRule({ cssRules, start }),
    style: (
      selectorText: string,
      style: StyleNames = ["color"],
      ...cssRules: object[]
    ) => new CSSStyleRule({ cssRules, selectorText, style }),
    importRule: ({
      layer,
      media: mediaText = "",
      sheet,
      supports: condition,
    }: ImportOptions) =>
      new CSSImportRule({
        layerName: layer ?? null,
        media: { mediaText },
        styleSheet: sheet ?? null,
        supportsText: condition ?? null,
      }),
  };
}
