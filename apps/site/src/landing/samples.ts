// The samples of the landing page. The CSS and the class names are what a build
// with `cascade: { layer: "acme" }` gives for them, formatted.

export const WRITE = `import { recipe } from "dx-styles";
import { tokens } from "./tokens";

export const button = recipe({
  base: {
    paddingInline: "16px",
    borderRadius: tokens.radius,
  },
  variants: {
    tone: {
      solid: { backgroundColor: tokens.accent },
      quiet: { "&:hover": { color: tokens.accent } },
    },
  },
  defaultVariants: { tone: "solid" },
});`;

export const BUILD = `@layer acme { @layer tokens, themes, components; }

@layer acme.components {
  .button_bt69j06__base {
    padding-inline: 16px;
    border-radius: var(--acme-radius);
  }
  .button_bt69j06__tone-solid {
    background-color: var(--acme-accent);
  }
  .button_bt69j06__tone-quiet:hover {
    color: var(--acme-accent);
  }
}`;

export const RENDER = `<button className={button({ tone: "quiet" })}>
  Cancel
</button>`;

export const PAGE = `<button
  class="button_bt69j06__base button_bt69j06__tone-quiet"
>
  Cancel
</button>`;

export const CSS = `const focusRing = css({
  "&:focus-visible": { outline: "2px solid", outlineOffset: "2px" },
});

const card = css(focusRing, {
  padding: "24px",
  "&:hover": { boxShadow: "0 2px 12px #0003" },
  "@media (width < 600px)": { padding: "16px" },
});`;

export const RECIPE = `const badge = recipe({
  base: { fontWeight: 600 },
  variants: {
    size: { sm: { fontSize: "12px" }, md: { fontSize: "14px" } },
  },
  defaultVariants: { size: "md" },
});

// in the component
badge({ size: "sm" });
badge({ size: "xl" }); // Type '"xl"' is not assignable to type …`;

export const SLOT_RECIPE = `const field = slotRecipe({
  slots: ["root", "control", "message"],
  base: { root: { display: "grid", gap: "6px" } },
  variants: {
    invalid: {
      true: {
        control: { borderColor: "crimson" },
        message: { color: "crimson" },
      },
    },
  },
});

// in the component
const { root, control, message } = field({ invalid: true });`;

export const TOKENS = `const tokens = createTokenContract(
  { accent: null, radius: null },
  { prefix: "acme" },
);

const dark = createTheme(tokens, {
  accent: "#7aa7ff",
  radius: "8px",
});

css({ color: tokens.accent }); // color: var(--acme-accent);`;

export const ASSIGN_VARS = `<section style={assignVars(tokens, { accent: user.color })}>
  …
</section>

// <section style="--acme-accent:teal">`;

export const KEYFRAMES = `const spin = keyframes({
  to: { transform: "rotate(360deg)" },
});

const spinner = css({
  animation: \`\${spin} 1s linear infinite\`,
});`;

export const CASCADE = `// The library builds with one name.
dxStylesProcessors({ cascade: { layer: "acme" } });`;

export const CASCADE_CSS = `/* The application orders its layers around it. */
@layer reset, acme, app;`;

export const PARTS = `export const select = defineParts(
  "acme-select",
  { root: {}, popup: { states: ["open"] } },
  { states: { open: { attribute: "data-state", value: "open" } } },
);

select.popup.className;
// "acme-select__popup"
select.popup.when.open;
// '.acme-select__popup[data-state="open"]'`;

export const VARIANTS = `export const styles = slotRecipe({
  parts: select,
  variants: {
    size: {
      sm: { popup: { padding: "4px" } },
      md: { popup: { padding: "8px" } },
    },
  },
  defaultVariants: { size: "md" },
  variantAttributes: ["popup"],
});

// in the component
variantAttributes(styles, { size: "sm" }); // { "data-size": "sm" }`;

export const VARIANTS_CSS = `/* in the application */
.acme-select__popup[data-size="sm"] {
  max-height: 12rem;
}`;

export const THEMES = `export const tokens = createGlobalTheme(":root", contract, {
  accent: "#d42e12",
  radius: "4px",
});

createGlobalTheme(
  '[data-acme-theme="dark"]',
  tokens,
  { accent: "#ff7a5c" },
  { sublayer: "themes", extra: { colorScheme: "dark" } },
);`;

export const MANIFEST = `{
  "key": "popup",
  "className": "acme-select__popup",
  "states": [
    {
      "name": "open",
      "selector": "[data-state=\\"open\\"]",
      "attribute": "data-state",
      "value": "open"
    }
  ]
}`;

export const CHECK = `dx-styles: the cascade layer "acme" is in the wrong place:
it belongs after theme, base and before components, utilities,
but the layers come in the order acme, theme, base, components,
utilities. Write this statement as the first rule of the first
stylesheet the application loads:
@layer theme, base, acme, components, utilities;
It moves only "acme"; check the place of every other layer in it.`;

export const INSTALL = `npm install dx-styles
npm install --save-dev @wyw-in-js/vite`;

export const CONFIG = `import wyw from "@wyw-in-js/vite";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [wyw({ prefixer: false })],
});`;

export const FIRST_STYLE = `import { css } from "dx-styles";

const card = css({
  display: "grid",
  gap: "12px",
});

export const Card = () => (
  <section className={card}>…</section>
);`;
