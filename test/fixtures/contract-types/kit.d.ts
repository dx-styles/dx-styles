// The declarations of a kit with a contract without groups and a nested one.
import type { TokenContract } from "dx-styles";

export declare const flat: TokenContract<{ readonly bg: null; readonly gap: null }>;
export declare const nested: TokenContract<{
  readonly color: { readonly bg: null; readonly fg: null };
  readonly gap: null;
}>;
