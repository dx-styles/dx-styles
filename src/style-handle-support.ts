export interface StyleHandleRegistry<TStyle> {
  collectStyleHandleClassNames(parts: readonly unknown[]): string[];
  hasClassName(token: string): boolean;
  normalizeStyleParts(parts: readonly unknown[]): TStyle;
  registerStyle(className: string, style: TStyle): void;
}

interface StyleHandleRegistryOptions<TStyle> {
  cloneStyle(style: TStyle): TStyle;
  createEmptyStyle(): TStyle;
  /** The class tokens of style handles; the registry reads them and adds those that it meets. */
  readonly handleClassNames: Set<string>;
  normalizeStyleParts(
    parts: readonly unknown[],
    readToken: (token: string) => null | TStyle,
  ): TStyle;
  readCssDescriptorClassNameRefs(value: unknown): readonly string[];
  readStyleHandleClassName(value: unknown): null | string;
}

function splitClassNameTokens(className: string): string[] {
  return className.split(/\s+/u).filter((token) => token.length > 0);
}

export function normalizeStyleHandleClassName(className: string): string {
  const normalizedClassName = Array.from(new Set(splitClassNameTokens(className))).join(" ");
  if (normalizedClassName.length === 0) {
    throw new Error("dx-styles style handles require a non-empty class name.");
  }

  return normalizedClassName;
}

/** Adds the class tokens of a style handle to the known ones. */
export function addHandleClassName(
  handleClassNames: Set<string>,
  className: string,
): void {
  splitClassNameTokens(className).forEach((token) => {
    handleClassNames.add(token);
  });
}

export function createStyleHandleRegistry<TStyle>(
  options: StyleHandleRegistryOptions<TStyle>,
): StyleHandleRegistry<TStyle> {
  const { handleClassNames } = options;
  const styleRegistry = new Map<string, TStyle>();

  function readRegisteredStyleToken(token: string): null | TStyle {
    if (handleClassNames.has(token)) {
      return options.cloneStyle(styleRegistry.get(token) ?? options.createEmptyStyle());
    }

    const style = styleRegistry.get(token);
    return style === undefined ? null : options.cloneStyle(style);
  }

  return {
    collectStyleHandleClassNames(parts) {
      // In argument order and with repeats: the composition of the caller
      // decides which occurrence wins (the last atom of a key, in cx).
      const collected: string[] = [];

      parts.forEach((part) => {
        if (typeof part === "string") {
          splitClassNameTokens(part)
            .filter((token) => handleClassNames.has(token))
            .forEach((token) => {
              collected.push(token);
            });
          return;
        }

        const descriptorClassNameRefs = options.readCssDescriptorClassNameRefs(part);
        if (descriptorClassNameRefs.length > 0) {
          descriptorClassNameRefs.forEach((className) => {
            addHandleClassName(handleClassNames, className);
            collected.push(className);
          });
          return;
        }

        const className = options.readStyleHandleClassName(part);
        if (className === null) {
          return;
        }

        addHandleClassName(handleClassNames, className);
        splitClassNameTokens(className).forEach((token) => {
          collected.push(token);
        });
      });

      return collected;
    },
    hasClassName: (token) => handleClassNames.has(token) || styleRegistry.has(token),
    normalizeStyleParts(parts) {
      return options.normalizeStyleParts(parts, readRegisteredStyleToken);
    },
    registerStyle(className, style) {
      styleRegistry.set(className, options.cloneStyle(style));
    },
  };
}
