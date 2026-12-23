---
"dx-styles": major
---

Give the leaves of a token contract defaults, names of their own and a choice of how names are made.

- A leaf of `createTokenContract()` may be an object: `{ $default: "4px" }` puts the default into every reference (`var(--acme-gap, 4px)`), and `{ $name: "gap" }` names the leaf as a plain string does. A default is a string or `0`, and must be a complete fallback of `var()`: closed strings, comments and brackets, no `;` and no `!` outside brackets, and only valid references in every `var()` inside it. A theme may leave out a leaf with a default.
- `case: "kebab"` writes the keys of a name in kebab case (`bgHover` gives `--acme-bg-hover`, `step10` stays `step10`). `naming: "hash"` makes every name that a leaf does not set itself from a hash of the prefix and the keys: `bgHover` under the prefix `acme-button` gives `--acme-button-blpjn6`. The hash takes in nothing else, so give each hashed contract a prefix of its own; two contracts with one prefix and one key share the property. Two leaves of a contract that get one kebab or hashed name are a build error, and so is a hashed name that another contract of the same file also has.
- **Breaking:** a prefix, a key that goes into a name, and an explicit name may hold only the characters that a CSS identifier allows: letters, digits, `-`, `_` and most non-ASCII letters. A space or a `.` in one of them is now an error, where 1.x wrote CSS that browsers drop. So is a no-break space or a `×`, which CSS does not allow in a name either, although browsers may accept it. Rename the key or give the leaf a `$name`; with `naming: "hash"` the keys may hold anything. The name `--` alone is an error too.
- **Breaking:** a key of a contract shape that starts with `$` is an error unless every key of its object does: such an object is now a leaf. Rename the key.
- **Breaking:** the name `--dx-styles-empty` is reserved.
- **Breaking:** the class names that `css()`, `recipe()`, `createTheme()` and `keyframes()` make without the build plugin (`dxs_`, `dxt_`, `dxk_`) no longer depend on the locale of the process, so some of them change. Update the snapshots that hold them.
