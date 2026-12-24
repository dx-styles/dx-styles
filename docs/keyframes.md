# Keyframes

Use `keyframes(...)` to declare a shareable animation. It returns the animation name as a
deterministic string — use it as `animationName`, inside an `animation` shorthand, across files,
in recipe variants, and in theme values.

```ts
import { css, keyframes } from "dx-styles";

export const spin = keyframes({
  from: { transform: "rotate(0deg)" },
  to: { transform: "rotate(360deg)" },
});

export const spinner = css({
  animation: `${spin} 1s linear infinite`,
});
```

At build time the frames are extracted into a static `@keyframes` rule and every reference embeds
the same generated name. Frame keys (`from`, `to`, `"0%"`, `"20%, 60%"`) are used verbatim; frame
values are declaration objects — token contract references work like anywhere else:

```ts
import { tokens } from "./tokens";

export const slide = keyframes({
  "0%": { insetInlineStart: 0, opacity: 0.4 },
  "100%": { insetInlineStart: tokens.motion.distance, opacity: 1 },
});
```

Frames accept declarations only. Nested selectors, at-rules, and the `$rtl`/`$noflip` markers are
invalid inside `@keyframes` and fail the build with a pointed error.

## Local one-off animations

A `@keyframes` block nested inside `css()` also works and stays local to that rule: the compiler
scopes the name (suffixing it with the rule's class) and rewrites `animation`/`animation-name`
declarations in the same rule.

```ts
export const indicator = css({
  animation: "pulse 2s ease-in-out infinite",
  "@keyframes pulse": {
    from: { opacity: 0.4 },
    to: { opacity: 1 },
  },
});
```

**The scoped name is invisible outside the declaring rule.** A neighboring `css()` that references
`pulse` compiles to a dangling `animation-name: pulse` that silently matches nothing. Use
`keyframes(...)` for anything shared.

Referencing a global animation you own (e.g. one declared in a plain `.css` file) needs no
special syntax — a rule without inline keyframes never rewrites animation names:

```ts
export const octocat = css({
  animation: "octocat-wave 560ms ease-in-out",
});
```

To declare an inline `@keyframes` under a global (unscoped) name, put `:global(...)` on the
declaration key. References may use the plain name or `:global(...)`; both emit the raw global
name:

```ts
export const wave = css({
  animation: "wave 2s infinite",
  "@keyframes :global(wave)": {
    from: { transform: "rotate(0)" },
    to: { transform: "rotate(10deg)" },
  },
});
```

Name collisions become your responsibility, as in plain CSS.

## An animation of another module

A style that takes an animation from another module needs that module in the bundle, since the
`@keyframes` rule is there. The build keeps a bare import for it:

```ts
import { css } from "dx-styles";
import { spin } from "./motion";

export const spinner = css({ animationName: spin });
// built: import "./motion"; export const spinner = "spinner_1x2y3z";
```

A package with a `sideEffects` list has to name the module there, the source and the built file:
`"./src/motion.ts", "./dist/motion.js"`. Otherwise the bundler drops the import with the rule: the
element does not move, and nothing reports it.
