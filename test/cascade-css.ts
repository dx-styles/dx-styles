import { type AtRule, type ChildNode, type Container, type Declaration, parse, type Rule } from "postcss";

/**
 * The full name of the layer that holds a declaration: the names of its
 * enclosing `@layer` at-rules, outermost first, joined by dots. Style rules
 * between them are skipped. Null for a declaration outside layers.
 */
export function layerOfDeclaration(cssText: string, property: string, value: string): null | string {
  const found: string[] = [];

  parse(cssText).walkDecls(property, (declaration: Declaration) => {
    if (declaration.value !== value) {
      return;
    }

    const names: string[] = [];
    for (
      let parent = declaration.parent as Container | undefined;
      parent !== undefined && parent.type !== "root";
      parent = parent.parent as Container | undefined
    ) {
      if (parent.type === "atrule" && (parent as AtRule).name.toLowerCase() === "layer") {
        names.unshift((parent as AtRule).params.trim());
      }
    }

    found.push(names.join("."));
  });

  if (found.length === 0) {
    throw new Error(`No declaration ${property}: ${value} in ${cssText}`);
  }

  return found[0] === "" ? null : found[0];
}

/** The names of the layers around a rule, outermost first, joined by dots and ending with one; "" outside layers. */
function layersAround(atRule: AtRule): string {
  const outer: string[] = [];
  for (
    let parent = atRule.parent as Container | undefined;
    parent !== undefined && parent.type !== "root";
    parent = parent.parent as Container | undefined
  ) {
    if (parent.type === "atrule" && (parent as AtRule).name.toLowerCase() === "layer") {
      outer.unshift((parent as AtRule).params.trim());
    }
  }

  return outer.map((name) => `${name}.`).join("");
}

/** The `@layer` statements of a stylesheet, in order, each as its list of full names. */
export function layerStatements(cssText: string): string[][] {
  const statements: string[][] = [];

  parse(cssText).walkAtRules("layer", (atRule) => {
    if (atRule.nodes === undefined) {
      const around = layersAround(atRule);
      statements.push(atRule.params.split(",").map((name) => `${around}${name.trim()}`));
    }
  });

  return statements;
}

/** Whether a rule is a layer statement, or a layer block that holds only statements. */
const isStatement = (node: ChildNode): boolean =>
  node.type === "atrule" &&
  node.name.toLowerCase() === "layer" &&
  (node.nodes === undefined || (node.nodes.length > 0 && node.nodes.every(isStatement)));

/** The full names in the layer statement that a stylesheet opens with; empty when another rule is first. */
export function openingStatement(cssText: string): string[] {
  const [first, second] = parse(cssText).nodes.filter(({ type }) => type !== "comment");
  if (first === undefined || !isStatement(first)) return [];
  const names = layerStatements(`${first.toString()};`).flat();

  // The statement of a kit built on others names their layers before the block of the kit's own. A block of a layer that
  // the first names already is of another file, joined to this one.
  return second !== undefined && isStatement(second) && (second as AtRule).nodes !== undefined &&
    (first as AtRule).nodes === undefined && !names.includes((second as AtRule).params.trim())
    ? [...names, ...layerStatements(second.toString()).flat()]
    : names;
}

/** The full name of the first layer block that holds rules; undefined when a stylesheet has none. */
export function firstLayerWithRules(cssText: string): string | undefined {
  const blocks: string[] = [];
  parse(cssText).walkAtRules("layer", (atRule) => {
    if (atRule.nodes !== undefined && !isStatement(atRule)) blocks.push(`${layersAround(atRule)}${atRule.params.trim()}`);
  });

  return blocks[0];
}

/**
 * The order in which a stylesheet first declares its full layer names, by its
 * statements and its blocks, the way a browser reads it.
 */
export function declaredLayerOrder(cssText: string): string[] {
  const order: string[] = [];
  const declare = (name: string) => {
    if (!order.includes(name)) {
      order.push(name);
    }
  };

  parse(cssText).walkAtRules("layer", (atRule) => {
    const prefix = layersAround(atRule);
    for (const name of atRule.params.split(",").map((entry) => entry.trim())) {
      const full = `${prefix}${name}`;
      const segments = full.split(".");
      segments.forEach((_segment, index) => {
        declare(segments.slice(0, index + 1).join("."));
      });
    }
  });

  return order;
}

/**
 * Whether a layer statement sits inside a style rule, where browsers ignore
 * it and Lightning CSS refuses it.
 */
export function hasStatementInsideStyleRule(cssText: string): boolean {
  let inside = false;

  parse(cssText).walkAtRules("layer", (atRule) => {
    if (atRule.nodes !== undefined) {
      return;
    }

    for (
      let parent = atRule.parent as Container | undefined;
      parent !== undefined && parent.type !== "root";
      parent = parent.parent as Container | undefined
    ) {
      if (parent.type === "rule") {
        inside = true;
      }
    }
  });

  return inside;
}

/**
 * The selectors of the rules that hold a declaration, in order: their items
 * trimmed and joined by ", ", and each class that matches `ownClass` written `.x`.
 */
export function selectorsOfDeclaration(cssText: string, property: string, value: string, ownClass: RegExp): string[] {
  const selectors: string[] = [];

  parse(cssText).walkDecls(property, (declaration: Declaration) => {
    if (declaration.value === value && declaration.parent?.type === "rule") {
      selectors.push(
        (declaration.parent as Rule).selector
          .split(",")
          .map((item) => item.trim().replace(/\s+/gu, " ").replace(ownClass, ".x"))
          .join(", "),
      );
    }
  });

  if (selectors.length === 0) {
    throw new Error(`No rule with ${property}: ${value} in ${cssText}`);
  }

  return selectors;
}

/** The first of the selectors that `selectorsOfDeclaration` finds. */
export function selectorOfDeclaration(cssText: string, property: string, value: string, ownClass: RegExp): string {
  return selectorsOfDeclaration(cssText, property, value, ownClass)[0];
}
