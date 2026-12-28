/**
 * `dx-styles/diagnostics`: development checks that a library calls in the
 * browser. The module imports nothing, so an application that loads it loads
 * no other part of dx-styles, and it does nothing on import.
 */

/**
 * The type of a DOM class by its name, or `never` in a program without the DOM
 * library. `dx-styles` exports the types of this module, so a build config or
 * a Node script that imports `dx-styles` has to type-check without one.
 */
type DomClass<TName extends string> =
  typeof globalThis extends Record<TName, { prototype: infer TInstance }>
    ? TInstance
    : never;

/**
 * Options of {@link checkCascade}. They are closed: an unknown key here or in
 * `anchors`, or another `output`, throws a `TypeError`, and so does a `layer`
 * that is not a name or an anchor list that is not a list of names.
 *
 * Callers build `CheckCascadeOptions`, which gains only optional members
 * within 2.x.
 */
export interface CheckCascadeOptions {
  /**
   * The library's layer, as in `cascade.layer` of its build: `"acme"`, or a
   * dotted name such as `"vendor.acme"`, which is placed by its first segment.
   */
  readonly layer: string;
  /**
   * The top-level layers that the library's layer belongs after and before. A
   * layer that no stylesheet declares is ignored, so one call serves
   * applications with and without it.
   */
  readonly anchors?: {
    readonly after?: readonly string[];
    readonly before?: readonly string[];
  };
  /** The document, the default, or a shadow root: layers are ordered per tree. */
  readonly root?: DomClass<"Document"> | DomClass<"ShadowRoot">;
  /**
   * `"console"`, the default, prints each problem once with `console.warn`;
   * `"return"` only returns the report.
   */
  readonly output?: "console" | "return";
}

/**
 * What {@link checkCascade} found.
 *
 * Only dx-styles builds `CascadeReport`. Within 2.x it gains only optional
 * members, and a minor may report problems that an earlier 2.x did not find.
 */
export interface CascadeReport {
  /**
   * `false` when the check could not run, and the lists are then empty: there
   * is no DOM, or the root's window lacks `CSSLayerBlockRule`,
   * `CSSLayerStatementRule`, `matchMedia` or `CSS.supports`, or the root has no
   * `styleSheets`.
   */
  readonly supported: boolean;
  /** The named top-level layers, in the order the browser gives them. */
  readonly order: readonly string[];
  readonly problems: readonly CascadeProblem[];
  /**
   * The stylesheets whose rules it could not read, such as those of another
   * origin, by their address. It skips them.
   */
  readonly unreadable: readonly string[];
}

/**
 * A problem that {@link checkCascade} reports.
 *
 * - `layer-order`: the library's layer is not between its anchors. `statement`
 *   is the `@layer` statement to put first, or `null` when the anchors are out
 *   of order themselves.
 * - `layer-missing`: no rule in the library's layer or its sublayers.
 * - `unlayered-reset`: an unlayered rule that applies to every `button`, `input`,
 *   `select`, `textarea` or `a`, as a reset does, and sets margin, padding, border,
 *   font, background or color, or `all`. A narrower rule, such as `.app button`,
 *   `button:hover` or one inside `@scope` or a style rule, is not reported.
 *   `selector` is the rule's whole selector, `properties` holds those of the
 *   six that it sets, and `href` is the address of its stylesheet, or `null`
 *   for an inline one.
 *
 * Only dx-styles builds `CascadeProblem`. Within 2.x each problem object gains
 * only optional members, and new kinds (union members) may join; every kind
 * keeps `readonly kind: string` and `readonly message: string`. So `problems`
 * may hold kinds a caller does not know: end a switch on `kind` with a default
 * branch that prints `message`.
 */
export type CascadeProblem =
  | {
      readonly kind: "layer-order";
      readonly message: string;
      readonly statement: string | null;
    }
  | {
      readonly kind: "layer-missing";
      readonly message: string;
    }
  | {
      readonly kind: "unlayered-reset";
      readonly message: string;
      readonly selector: string;
      readonly properties: readonly string[];
      readonly href: string | null;
    };

type DomWindow = Window & typeof globalThis;

interface Reset {
  readonly href: string | null;
  readonly properties: readonly string[];
  readonly selector: string;
}

/** Where a rule stands: the layer around it, the address of its sheet, and what it can reach. */
interface Place {
  /** The full name of the layer, with an empty segment for an anonymous one; `null` outside layers. */
  readonly layer: string | null;
  readonly href: string | null;
  /** `false` inside a style rule, `@scope` and the like, where `button` is not every button. */
  readonly wholePage: boolean;
}

interface Walk {
  readonly found: boolean;
  readonly order: readonly string[];
  readonly resets: readonly Reset[];
  readonly unreadable: readonly string[];
}

const OPTION_KEYS: readonly string[] = ["layer", "anchors", "root", "output"];
const ANCHOR_KEYS: readonly string[] = ["after", "before"];
const RESET_ELEMENTS: readonly string[] = [
  "button",
  "input",
  "select",
  "textarea",
  "a",
];
const RESET_PROPERTIES: readonly string[] = [
  "margin",
  "padding",
  "border",
  "font",
  "background",
  "color",
];

/**
 * One or more CSS identifiers joined by dots, escapes included. An escape takes
 * all its digits: with a choice, a long wrong name would take minutes.
 */
const LAYER_NAME =
  /^(?:(?!-?(?:\d|\.|$))(?:[\w\u0080-\u{10ffff}-]|\\(?:[\da-f]{6}|[\da-f]{1,5}(?![\da-f]))[ \t\n\r\f]?|\\[^\n\da-f])+(?:\.(?!$)|$))+$/iu;

const isLayerName = (value: unknown) =>
  typeof value === "string" && LAYER_NAME.test(value);

const show = (value: unknown) =>
  typeof value === "string" ? JSON.stringify(value) : String(value);

/** The first segment of a layer name; a dot after a backslash belongs to the segment. */
const topLevel = (name: string) => /^(?:\\.|[^.\\])*/su.exec(name)?.[0] ?? name;

const isObject = (value: unknown) =>
  typeof value === "object" && value !== null;

function checkOptions(options: CheckCascadeOptions): void {
  if (!isObject(options)) {
    throw new TypeError(
      `dx-styles: checkCascade() got options ${show(options)}. Pass an object with the library's layer, such as { layer: "acme" }.`,
    );
  }

  const unknownOption = Object.keys(options).find(
    (key) => !OPTION_KEYS.includes(key),
  );
  if (unknownOption !== undefined) {
    throw new TypeError(
      `dx-styles: checkCascade() got an unknown option ${show(unknownOption)}. Its options are layer, anchors, root and output.`,
    );
  }

  const { anchors = {}, layer, output = "console" } = options;
  if (!isObject(anchors)) {
    throw new TypeError(
      `dx-styles: checkCascade() got anchors ${show(anchors)}. Pass an object with lists of layer names, such as { after: ["base"], before: ["utilities"] }.`,
    );
  }

  const unknownAnchor = Object.keys(anchors).find(
    (key) => !ANCHOR_KEYS.includes(key),
  );
  if (unknownAnchor !== undefined) {
    throw new TypeError(
      `dx-styles: checkCascade() got an unknown key ${show(unknownAnchor)} in anchors. Its keys are after and before.`,
    );
  }

  if (output !== "console" && output !== "return") {
    throw new TypeError(
      `dx-styles: checkCascade() got output ${show(output)}. Its values are "console" and "return".`,
    );
  }

  if (!isLayerName(layer)) {
    throw new TypeError(
      `dx-styles: checkCascade() got layer ${show(layer)}. Pass the library's cascade layer, such as "acme" or "vendor.acme".`,
    );
  }

  for (const [key, names] of Object.entries<unknown>(anchors)) {
    if (
      names !== undefined &&
      !(Array.isArray(names) && names.every(isLayerName))
    ) {
      throw new TypeError(
        `dx-styles: checkCascade() got anchors.${key} ${JSON.stringify(names)}. Pass a list of layer names, such as ["theme", "base"].`,
      );
    }
  }
}

/**
 * The window of `root` when the check can run there, or `null`. It asks for
 * the CSSOM classes, since some DOMs without layers answer `true` to any
 * `CSS.supports()` query, and it reads only, since parsing a probe sheet would
 * write to the CSSOM.
 */
function supportedWindow(root: Document | ShadowRoot): DomWindow | null {
  const view = (root.ownerDocument ?? root).defaultView;

  return view &&
    typeof view.CSSLayerBlockRule === "function" &&
    typeof view.CSSLayerStatementRule === "function" &&
    typeof view.matchMedia === "function" &&
    typeof (view.CSS as typeof CSS | undefined)?.supports === "function" &&
    (root.styleSheets as StyleSheetList | undefined)
    ? view
    : null;
}

/**
 * Each of {@link RESET_ELEMENTS} as a library may render it, with a class of its own, in a document
 * apart from the page. A rule that matches one of them restyles such elements all over the page,
 * however its selector says so: `button`, `:where(button, input)`, `*:not(img)`.
 */
function createResetTargets(document: Document): readonly Element[] {
  const { body } = document.implementation.createHTMLDocument("");
  const append = (name: string) =>
    body.appendChild(body.ownerDocument.createElement(name));

  // The elements between them keep out `a:last-child` and `button + input`.
  append("i");
  return RESET_ELEMENTS.map((name) => {
    const target = append(name);
    target.className = "dx-styles-reset-target";
    if (name === "a") {
      target.setAttribute("href", "#");
    }
    append("i");
    return target;
  });
}

function isResetSelector(
  selector: string,
  targets: readonly Element[],
): boolean {
  try {
    return targets.some((target) => target.matches(selector));
  } catch {
    // The selector engine of a test DOM does not know every selector that its CSSOM keeps.
    return false;
  }
}

/**
 * Those of {@link RESET_PROPERTIES} that a rule sets, as shorthands or as
 * longhands. `all` sets each of them, and some browsers list it by its name.
 */
function resetProperties(style: CSSStyleDeclaration): string[] {
  const names = Array.from(style);

  return RESET_PROPERTIES.filter((property) =>
    names.some(
      // `color-scheme` is no part of `color`, which has no longhands.
      (name) =>
        name === "all" ||
        name === property ||
        (property !== "color" && name.startsWith(`${property}-`)),
    ),
  );
}

/**
 * Reads the stylesheets of `root` and replays the layer order of CSS Cascade 5:
 * top-level layers rank in the order in which their names are first declared,
 * by a statement or by a block. Minifiers split one statement into several and
 * other tools write statements of their own, so no statement is looked for.
 */
function walk(
  root: Document | ShadowRoot,
  view: DomWindow,
  library: string,
): Walk {
  const order: string[] = [];
  const resets: Reset[] = [];
  const unreadable: string[] = [];
  const resetTargets = createResetTargets(root.ownerDocument ?? root);
  let found = false;

  // An adopted shadow tree can keep CSS rules from its original window. In that case the
  // browser's interface tag identifies the rule even though its prototype belongs to that window.
  const isRule = <
    TName extends
      | "CSSContainerRule"
      | "CSSImportRule"
      | "CSSLayerBlockRule"
      | "CSSLayerStatementRule"
      | "CSSMediaRule"
      | "CSSStyleRule"
      | "CSSSupportsRule",
  >(
    rule: CSSRule,
    name: TName,
  ): rule is InstanceType<DomWindow[TName]> => {
    const ruleClass: unknown = view[name];
    if (typeof ruleClass !== "function") return false;
    return (
      rule instanceof ruleClass ||
      (typeof view.CSSRule === "function" &&
        !(rule instanceof view.CSSRule) &&
        Object.prototype.toString.call(rule) === `[object ${name}]`)
    );
  };

  // A stub of `matchMedia` in a test setup may return nothing.
  const matches = (media: MediaList | null | undefined) =>
    !media?.mediaText ||
    (view.matchMedia(media.mediaText) as MediaQueryList | undefined)
      ?.matches === true;

  const declare = (name: string) => {
    const top = topLevel(name);
    if (top !== "" && !order.includes(top)) {
      order.push(top);
    }
  };

  /** The place inside a layer; declares the layer when it is a top-level one. */
  const enter = (name: string, place: Place): Place => {
    if (place.layer === null) {
      declare(name);
      return { ...place, layer: name };
    }

    return { ...place, layer: `${place.layer}.${name}` };
  };

  const walkSheet = (sheet: CSSStyleSheet, place: Omit<Place, "href">) => {
    if (sheet.disabled || !matches(sheet.media)) {
      return;
    }

    let rules: CSSRuleList;
    try {
      rules = sheet.cssRules;
    } catch {
      unreadable.push(sheet.href ?? "an inline stylesheet");
      return;
    }
    walkRules(rules, { ...place, href: sheet.href });
  };

  const walkRules = (rules: CSSRuleList, place: Place) => {
    for (const rule of Array.from(rules)) {
      if (isRule(rule, "CSSLayerStatementRule")) {
        if (place.layer === null) {
          rule.nameList.forEach(declare);
        }
      } else if (isRule(rule, "CSSLayerBlockRule")) {
        walkRules(rule.cssRules, enter(rule.name, place));
      } else if (isRule(rule, "CSSImportRule")) {
        // The layer is declared even when the sheet did not load, but only under the import's conditions.
        if (
          matches(rule.media) &&
          (rule.supportsText == null || view.CSS.supports(rule.supportsText))
        ) {
          const inside =
            rule.layerName == null ? place : enter(rule.layerName, place);
          if (rule.styleSheet) {
            walkSheet(rule.styleSheet, inside);
          }
        }
      } else {
        found ||=
          place.layer === library ||
          place.layer?.startsWith(`${library}.`) === true;
        walkOther(rule, place);
      }
    }
  };

  const walkOther = (rule: CSSRule, place: Place) => {
    // `@media` and `@supports` count when they hold now; every other condition, such as
    // `@container`, can differ from element to element, so its layers always count.
    if (
      (isRule(rule, "CSSMediaRule") && !matches(rule.media)) ||
      (isRule(rule, "CSSSupportsRule") &&
        !view.CSS.supports(rule.conditionText))
    ) {
      return;
    }

    if (
      isRule(rule, "CSSStyleRule") &&
      place.layer === null &&
      place.wholePage &&
      isResetSelector(rule.selectorText, resetTargets)
    ) {
      const properties = resetProperties(rule.style);
      if (properties.length > 0) {
        resets.push({
          href: place.href,
          properties,
          selector: rule.selectorText,
        });
      }
    }

    const { cssRules } = rule as { readonly cssRules?: CSSRuleList };
    if (cssRules) {
      const wholePage =
        place.wholePage &&
        (isRule(rule, "CSSMediaRule") ||
          isRule(rule, "CSSSupportsRule") ||
          isRule(rule, "CSSContainerRule"));
      walkRules(cssRules, { ...place, wholePage });
    }
  };

  for (const sheet of [
    ...Array.from(root.styleSheets),
    ...Array.from(
      (root.adoptedStyleSheets as CSSStyleSheet[] | undefined) ?? [],
    ),
  ]) {
    walkSheet(sheet, { layer: null, wholePage: true });
  }

  return { found, order, resets, unreadable };
}

/** The `layer-order` problem of the library's top-level layer, or `null` when it is between its anchors. */
function orderProblem(
  order: readonly string[],
  library: string,
  anchors: NonNullable<CheckCascadeOptions["anchors"]>,
): CascadeProblem | null {
  const own = topLevel(library);
  const declared = (names: readonly string[] | undefined) => {
    const tops = (names ?? []).map(topLevel);
    return order.filter((name) => name !== own && tops.includes(name));
  };
  const after = declared(anchors.after);
  const before = declared(anchors.before);
  const place = order.indexOf(own);

  if (
    place < 0 ||
    (after.every((name) => order.indexOf(name) < place) &&
      before.every((name) => order.indexOf(name) > place))
  ) {
    return null;
  }

  // Both lists are in the order found, so the library goes between these two.
  const last = after.at(-1);
  const first = before.at(0);
  const belongs = [
    ...(last === undefined ? [] : [`after ${after.join(", ")}`]),
    ...(first === undefined ? [] : [`before ${before.join(", ")}`]),
  ].join(" and ");
  const name =
    own === library
      ? `"${own}"`
      : `"${own}", the top-level layer of "${library}",`;
  const problem = `dx-styles: the cascade layer ${name} is in the wrong place: it belongs ${belongs}, but the layers come in the order ${order.join(", ")}.`;

  if (
    last !== undefined &&
    first !== undefined &&
    order.indexOf(first) <= order.indexOf(last)
  ) {
    const reason =
      first === last
        ? `${first} is in both lists of anchors.`
        : `${first} comes before ${last}, but belongs after it. Write one statement that puts every layer named here in the order that the library documents, as the first rule of the first stylesheet the application loads.`;
    return {
      kind: "layer-order",
      message: `${problem} No place fits: ${reason}`,
      statement: null,
    };
  }

  const names = order.filter((layer) => layer !== own);
  names.splice(
    last === undefined ? names.indexOf(first ?? "") : names.indexOf(last) + 1,
    0,
    own,
  );
  const statement = `@layer ${names.join(", ")};`;

  return {
    kind: "layer-order",
    message: `${problem} Write this statement as the first rule of the first stylesheet the application loads: ${statement} It moves only "${own}"; check the place of every other layer in it.`,
    statement,
  };
}

function missingProblem(
  library: string,
  unreadable: readonly string[],
): CascadeProblem {
  const hint =
    unreadable.length > 0
      ? ` These stylesheets could not be read and may hold it: ${unreadable.join(", ")}.`
      : "";

  return {
    kind: "layer-missing",
    message: `dx-styles: no rule was found in the cascade layer "${library}" or its sublayers. Load the library's CSS before the check runs, and pass the layer that its build writes (\`cascade.layer\`).${hint}`,
  };
}

function resetProblem(
  library: string,
  { href, properties, selector }: Reset,
): CascadeProblem {
  return {
    href,
    kind: "unlayered-reset",
    message: `dx-styles: the unlayered rule "${selector}" in ${href ?? "an inline stylesheet"} sets ${properties.join(", ")} and beats the rules of the cascade layer "${library}". An application names a layer before "${topLevel(library)}" in the first rule of its first stylesheet, such as \`@layer reset, ${topLevel(library)};\`, and puts such rules into it: \`@layer reset { … }\` around them, or \`@import "./reset.css" layer(reset);\`, except in Next.js with webpack, which drops the import. A library moves its own global file into a sublayer before \`themes\`, such as "${library}.base", and opens the file with the statement of all its sublayers.`,
    properties,
    selector,
  };
}

/**
 * Checks in development that the page orders the library's cascade layer as
 * the library documents it. It reads the stylesheets of `root` and changes
 * nothing. Call it after hydration, on a page that renders the library:
 *
 * @example
 * ```ts
 * if (process.env.NODE_ENV === "development") {
 *   checkCascade({
 *     layer: "acme",
 *     anchors: { after: ["theme", "base"], before: ["components", "utilities"] },
 *   });
 * }
 * ```
 *
 * It reports the library's layer outside its anchors with the `@layer`
 * statement to add, a library layer without rules, and unlayered resets, which
 * beat every layer. Without a DOM, or in one without layer support, it returns
 * `{ supported: false, order: [], problems: [], unreadable: [] }` and prints
 * nothing. It throws a `TypeError` for options it does not know, and never on
 * what it reads.
 */
export function checkCascade(options: CheckCascadeOptions): CascadeReport {
  checkOptions(options);

  const { anchors = {}, layer, output = "console" } = options;
  const root =
    options.root === undefined
      ? (globalThis.document as Document | undefined)
      : options.root;
  const view = root ? supportedWindow(root) : null;
  if (!root || !view) {
    return { order: [], problems: [], supported: false, unreadable: [] };
  }

  const { found, order, resets, unreadable } = walk(root, view, layer);
  const misplaced = orderProblem(order, layer, anchors);
  const problems = [
    ...(misplaced ? [misplaced] : []),
    ...(found ? [] : [missingProblem(layer, unreadable)]),
    ...resets.map((reset) => resetProblem(layer, reset)),
  ];

  if (output === "console") {
    for (const { message } of problems) {
      console.warn(message);
    }
  }

  return { order, problems, supported: true, unreadable };
}
