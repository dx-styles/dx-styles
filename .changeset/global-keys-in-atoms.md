---
"dx-styles": major
---

**Breaking** in the atomic output: a selector key with `:global(` builds only as a `":global()"` block, and the message names what to write. Versions of WyW read other such keys in different ways. The atomic output kept the reading of WyW before 2.9, so with WyW 2.9 `"&:global(.is-on)"` was every `.is-on` of the page there, and this element with `.is-on` in the semantic output, with no message. The semantic output has these errors only under `cascade`.

- For a rule of the style's own element write the key without `:global()`: `".dark &"` for `"& :global(.dark)"` and `":global(.dark) &"`, and `"&.is-on"` for `"&:global(.is-on)"`. The class names in a key stay as you write them. A list has `&` in every item: `".dark &, .dim &"`.
- For a rule of the whole page write the selector as a key of the block: `":global()": { body: { … } }` for `":global(body)"`. A key for both, such as `"&:hover, :global(.chip)"`, becomes two.
- In a block these are errors too: `:global(` in a key, a declaration directly in the block, an `&`, an empty item or a combinator at the start or end in a key directly in the block, and below such a key an `&` that does not stand first.
- `"@keyframes :global(<name>)"` builds as before.

A build names one key at a time, so search your sources for `:global(`. [`:global()` keys](https://github.com/dx-styles/dx-styles/blob/main/docs/wyw-integration.md#global-keys).
