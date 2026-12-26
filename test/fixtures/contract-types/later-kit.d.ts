// The declarations of a kit built with a later 2.x, whose contracts have leaf
// keys that this version does not know.
import type { TokenContract } from "dx-styles";

type Part = {
  readonly block: "acme-button";
  readonly key: "root";
  readonly kind: "dx-styles/part";
  readonly version: 1;
};

export declare const flat: TokenContract<{
  readonly aliases: { readonly $aliases: readonly ["--acme-old-fg"] };
  readonly inherits: { readonly $inherits: false };
  readonly initial: { readonly $initialValue: "red" };
  readonly runtime: { readonly $runtime: { readonly setOn: readonly [Part] } };
  readonly syntax: { readonly $syntax: "<color>" };
}>;

export declare const inherits: TokenContract<{
  readonly color: { readonly bg: null; readonly fg: { readonly $inherits: false } };
}>;
export declare const aliases: TokenContract<{
  readonly color: { readonly bg: null; readonly fg: { readonly $aliases: readonly ["--acme-old-fg"] } };
}>;
export declare const runtime: TokenContract<{
  readonly color: {
    readonly bg: null;
    readonly fg: { readonly $runtime: { readonly setOn: readonly [Part] } };
  };
}>;
export declare const today: TokenContract<{
  readonly color: { readonly bg: null; readonly fg: { readonly $default: "red" } };
}>;

// A key that starts with `$` on a group, and a default that is a function.
export declare const groupKey: TokenContract<{
  readonly surface: { readonly $category: "Surface"; readonly bg: null; readonly fg: null };
}>;
// The value of a group itself, beside other leaves and alone.
export declare const ownValue: TokenContract<{
  readonly accent: { readonly $root: null; readonly hover: null };
  readonly brand: { readonly $root: null };
  readonly gap: { readonly $root: { readonly $default: "4px" } };
}>;
export declare const functionDefault: TokenContract<{
  readonly bg: { readonly $default: () => string };
  readonly fg: null;
}>;
export declare const nestedFunctionDefault: TokenContract<{
  readonly color: { readonly bg: { readonly $default: () => string }; readonly fg: null };
}>;
export declare const untyped: TokenContract<{ readonly any: any; readonly unknown: unknown }>;
