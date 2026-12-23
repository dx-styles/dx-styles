/**
 * Reading the custom property name of a `var()` reference: a contract leaf or a
 * `createVar()` handle.
 *
 * The build of the processors (`tsconfig.wyw.json`) and the build of `dist/`
 * both compile this one file, so the WyW processors, the preeval runtime and the
 * runtime entries read a reference the same way. It imports nothing and has no
 * top-level `await`, so `require()` can load it.
 */

/**
 * A `var()` reference, with or without a fallback. Only the name is read: the
 * fallback comes from the library that declared the property, whose build checks
 * it, and a page should not pay for a check on each render.
 */
const REFERENCE = /^var\([ \t\n\r\f]*(--[-\w\u{80}-\u{10ffff}]+)[ \t\n\r\f]*(?:,[^]*)?\)$/iu;

/**
 * Reads the custom property name of a contract leaf: `--a` from `var(--a)`,
 * `var(--a, 4px)` and `var(--a, var(--b))`. A string that is no such reference
 * keeps the name that 1.7.1 read, up to the first `)`.
 */
export function readContractLeafName(leaf: string): null | string {
  return (REFERENCE.exec(leaf) ?? /^var\((--[^)]+)\)$/u.exec(leaf))?.[1] ?? null;
}

/**
 * Reads the custom property name of a `createVar()` handle or a contract leaf. A
 * string that is no such reference keeps the name that 1.7.1 read, which holds no
 * `)` and no `,`.
 */
export function readVarHandleName(handle: string): null | string {
  // JavaScript may pass a value that is not a string; 1.7.1 read its string form.
  const reference = String(handle);
  return (REFERENCE.exec(reference) ?? /^var\((--[^),]+)\)$/u.exec(reference))?.[1] ?? null;
}
