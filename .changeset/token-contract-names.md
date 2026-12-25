---
"dx-styles": major
---

Give the leaves of a token contract defaults, names of their own and a choice of how names are made. See [Leaves](https://github.com/dx-styles/dx-styles/blob/main/docs/tokens-and-themes.md#leaves).

- A leaf of `createTokenContract()` may be an object: `{ $default: "4px" }` puts the default into every reference, `var(--acme-gap, 4px)`, and `{ $name: "gap" }` names the leaf as a plain string does. A theme may leave out a leaf with a default.
- `case: "kebab"` writes the keys of a name in kebab case: `bgHover` gives `--acme-bg-hover`. `naming: "hash"` makes the names from a hash of the prefix and the keys: `bgHover` under the prefix `acme-button` gives `--acme-button-blpjn6`. Give each hashed contract a prefix of its own.
- **Breaking:** a prefix, a key that goes into a name, and an explicit name may hold only letters, digits, `-`, `_` and most non-ASCII letters. A space or a `.` in one of them is an error, where 1.x wrote CSS that browsers drop. Rename the key, or give the leaf a `$name`.
- **Breaking:** a key of a contract shape that starts with `$` is an error unless every key of its object does: such an object is now a leaf. Rename the key.
