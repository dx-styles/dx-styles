/**
 * The cascade of a library's build: its own layer, the sublayers of its roles,
 * the layers of the kits it is built on, and the preprocessor WyW runs.
 *
 * @example
 * ```ts
 * const cascade: CascadeOptions = {
 *   layer: "acme",
 *   sublayers: ["tokens", "themes", "contrast", "components"],
 * };
 * ```
 */
export interface CascadeOptions {
  /**
   * The library's layer, the one name applications write in their statement: a
   * CSS layer name such as `"acme"`, or a dotted one such as `"vendor.acme"`
   * that puts the library inside an outer layer.
   */
  readonly layer: string;
  /**
   * Sublayers in ascending priority. Default `["tokens", "themes", "components"]`.
   * A given list holds these three role names in this relative order and may
   * add other names anywhere. Each name is one CSS identifier without dots,
   * listed once.
   */
  readonly sublayers?: readonly string[];
  /**
   * The layers of the dx-styles kits this build is built on, such as
   * `["acme"]` for a kit built on `acme`. Each entry equals a layer that a
   * package in `dependencies` or `peerDependencies` publishes in its
   * `package.json` as `"dx-styles": { "layers": [...] }`, dots included; never
   * an application layer. Default `[]`.
   */
  readonly after?: readonly string[];
  /**
   * What WyW's `preprocessor` is: `"stylis"`, the default, for WyW's default;
   * `"none"` for WyW's `"none"` or a custom preprocessor that leaves nested
   * statements in place.
   */
  readonly preprocessor?: "none" | "stylis";
}

/**
 * Option types for dx-styles's WyW processors.
 *
 * dx-styles namespaces its processor options under the `dxStyles` key inside WyW's
 * processor-options bag. A build config gets their types through
 * {@link dxStylesProcessors}:
 *
 *   wyw({ processors: dxStylesProcessors({ cascade: { layer: "acme" } }) })
 *
 * The processors read it back from `this.options.processors.dxStyles`. An
 * unknown key or a value of a wrong type there is a build error.
 */
export interface DxStylesProcessorOptions {
  /**
   * Collapse recipe/slotRecipe scoped class names to short deterministic hashes
   * instead of the verbose length-prefixed hex segments. Off by default.
   */
  readonly minifyClassNames?: boolean;
  /**
   * Cascade layer for the emitted style rules, such as `"dx"` or
   * `"dx.components"`. Unlayered application styles then override them
   * whatever their specificity and the order of the stylesheets. Semantic
   * output model only; off by default. Not together with `cascade`. See
   * docs/wyw-integration.md.
   */
  readonly layer?: string;
  /**
   * Output model of the processors. `"semantic"` (the default) emits one class
   * per style. `"atomic"` emits one shared class per declaration (an atom) and
   * fails the build when a style's result would depend on declaration order;
   * see docs/atomic-output.md.
   */
  readonly output?: "semantic" | "atomic";
  /**
   * The library's cascade: its layer, the sublayers of its roles and the kits
   * it is built on. Semantic output model only; not together with `layer`. See
   * docs/wyw-integration.md.
   */
  readonly cascade?: CascadeOptions;
}

/**
 * The processor options of a WyW config for dx-styles: returns
 * `{ dxStyles: options }`, which WyW's `processors` option takes. The return
 * type names no type of WyW and does not repeat the options, so it also fits
 * next to a dx-styles 1.x copy whose option types differ.
 *
 * dx-styles adds no key to WyW's `WywInJsProcessorOptions`. Next to a dx-styles
 * 1.x copy in the same program, which still adds `dxStyles` to that interface,
 * neither a plain literal nor `satisfies DxStylesProcessorOptions` can type a
 * 2.x key; this function types them through its parameter, so a misspelled key
 * fails here.
 *
 * @example
 * ```ts
 * wyw({ processors: dxStylesProcessors({ cascade: { layer: "acme" } }) });
 * wyw({
 *   processors: {
 *     ...dxStylesProcessors({ cascade: { layer: "acme" } }),
 *     otherProcessor: { enabled: true },
 *   },
 * });
 * ```
 */
export function dxStylesProcessors(options: DxStylesProcessorOptions): { readonly dxStyles: object } {
  return { dxStyles: options };
}
