# Explain Tooling

The extraction pipeline can emit `dx-styles:explain` metadata that maps generated classes back to
authoring symbols, variant branches, source locations, and composition edges.

Run the command in a checkout of this repository, since the npm package does not have it. It reads a
metadata file of WyW:

```sh
bun run explain -- path/to/button.wyw-in-js.json button_bpgambz__tone-accent
```

```text
button_bpgambz__tone-accent
  symbol: button
  source: button.js:2:22
  kind: recipe
  node: variant
  variant: tone=accent
  selector: .button_bpgambz__tone-accent
  css file: button.css
  css: background-color:var(--button-accent-bg);
  compose: none
```

A global theme has no class. Ask for its selector, as the call has it:

```sh
bun run explain -- path/to/file.wyw-in-js.json '[data-acme-theme="dark"]'
```

Use explain output when reviewing CSS diffs, debugging generated class names, or tracing variant
composition.
