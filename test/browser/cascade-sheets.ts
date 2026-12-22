// Stylesheets of the layer-order cases. Each case renders some of them, in order, and reads
// margin-top and padding-top of `<div class="c m4 p2">`.

/** Library CSS that names the application's layers: a placement statement, its sublayers, rules. */
export const libraryNamingApplicationLayers = `
  @layer theme, base, acme, components, utilities;
  @layer acme.tokens, acme.themes, acme.components;
  @layer acme.components { .c { padding: 5px } }`;

/** Library CSS with only its own layers. */
export const libraryWithOwnLayers = `
  @layer acme.tokens, acme.themes, acme.components;
  @layer acme.components { .c { padding: 5px } }`;

/** An application with a layer that the library's statement does not name (reset), lowest by intent. */
export const applicationWithReset = `
  @layer reset, base, components, utilities;
  @layer reset { * { margin: 0 } }
  @layer utilities { .m4 { margin: 16px } }`;

/** A Tailwind-like application: utilities in a layer. */
export const tailwindLike = `
  @layer theme, base, components, utilities;
  @layer utilities { .p2 { padding: 8px } }`;

/** A nested sublayer with a more specific rule than the rule of its parent layer. */
export const nestedSublayer = `
  @layer acme.tokens, acme.themes, acme.components;
  @layer acme.components { .c { padding: 5px } }
  @layer acme.components.x { .c.c.c.c { padding: 9px } }`;

/** Library CSS with a top-level layer and a trailing layer of its own (`acme-final`). */
export const libraryComponents = `@layer acme.tokens,acme.themes,acme.components;@layer acme.components{.acme-btn{color:blue}}`;
export const libraryTrailingLayer = `@layer acme-final{.acme-btn[data-disabled]{color:gray}}`;

/** An application whose statement names the library's layer before its own utilities. */
export const applicationNamingLibrary = `@layer properties, theme, base, acme, components, utilities;@layer utilities{.text-red{color:red}}`;

/** The same application with the library's trailing layer named after its utilities. */
export const applicationNamingTrailingLayer = `@layer properties, theme, base, acme, components, utilities, acme-final;@layer utilities{.text-red{color:red}}`;

/** Two libraries that each name the application's layers around their own. */
export const firstLibraryNamingApplicationLayers = `@layer theme, base, a, components, utilities; @layer a { .c { padding: 5px } }`;
export const secondLibraryNamingApplicationLayers = `@layer theme, base, b, components, utilities; @layer b { .c { padding: 7px } }`;
