import { css, keyframes, recipe, slotRecipe } from "dx-styles";

import { accent, tokens } from "../theme/contract";

// The sheets start a little out of register, as on a press that is being set up.
const fromAbove = keyframes({ from: { transform: "translate(-3%, -7%)" } });
const fromTheRight = keyframes({ from: { transform: "translate(8%, 2%)" } });
const fromBelow = keyframes({ from: { transform: "translate(-2%, 8%)" } });

const settle = (name: string): Record<string, unknown> => ({
  "@media (prefers-reduced-motion: no-preference)": {
    animation: `${name} 900ms cubic-bezier(0.2, 0.8, 0.2, 1)`,
  },
});

export const stage = css({
  position: "relative",
  isolation: "isolate",
  width: "100%",
  height: "clamp(560px, 47vw, 660px)",
  "@media (max-width: 960px)": { height: "600px" },
  "@media (max-width: 520px)": { height: "540px" },
});

export const plates = css({ position: "absolute", inset: 0, isolation: "isolate" });

export const plate = recipe({
  base: {
    position: "absolute",
    mixBlendMode: "multiply",
    transition: "background-color 220ms, transform 320ms cubic-bezier(0.2, 0.8, 0.2, 1)",
    "@media (prefers-reduced-motion: reduce)": { transition: "none" },
  },
  variants: {
    layer: {
      tokens: { insetInlineStart: 0, top: 0, width: "70%", height: "77%", ...settle(fromAbove) },
      themes: {
        insetInlineStart: "18%",
        insetInlineEnd: 0,
        top: "13%",
        height: "62%",
        ...settle(fromTheRight),
      },
      components: {
        insetInlineStart: "9%",
        bottom: 0,
        width: "69%",
        height: "74%",
        ...settle(fromBelow),
        "@media (max-width: 520px)": { width: "91%" },
      },
    },
    on: {
      true: {},
      false: { backgroundColor: "transparent", outline: `2px dashed ${tokens.color.rule}` },
    },
  },
  compoundVariants: [
    { layer: "tokens", on: true, css: { backgroundColor: tokens.color.yellow } },
    { layer: "themes", on: true, css: { backgroundColor: tokens.color.pink } },
    { layer: "components", on: true, css: { backgroundColor: tokens.color.blue } },
  ],
});

/** A label on the part of a sheet that no other sheet covers. */
export const label = slotRecipe({
  slots: ["root", "switch", "box", "code"],
  base: {
    root: { position: "absolute", color: tokens.color.black },
    switch: {
      display: "inline-flex",
      alignItems: "center",
      gap: "10px",
      minHeight: "44px",
      fontSize: "19px",
      fontStretch: "85%",
      fontWeight: 700,
      cursor: "pointer",
    },
    box: {
      flex: "none",
      appearance: "none",
      display: "grid",
      placeItems: "center",
      width: "22px",
      height: "22px",
      margin: 0,
      border: "2.5px solid currentColor",
      color: "inherit",
      cursor: "pointer",
      "&:checked::before": {
        content: '""',
        width: "6px",
        height: "11px",
        marginTop: "-3px",
        borderInlineEnd: "3px solid currentColor",
        borderBlockEnd: "3px solid currentColor",
        transform: "rotate(45deg)",
      },
      "&:focus-visible": { outlineColor: "currentColor" },
    },
    code: {
      display: "block",
      fontFamily: tokens.font.mono,
      fontSize: "12.5px",
      fontStretch: "75%",
      lineHeight: 1.6,
      whiteSpace: "pre",
      "@media (max-width: 520px)": { fontSize: "11px" },
    },
  },
  variants: {
    layer: {
      tokens: { root: { insetInlineStart: "18px", top: "8px" } },
      themes: {
        root: {
          insetInlineStart: "78%",
          insetInlineEnd: 0,
          top: "13%",
          padding: "12px 0 0 16px",
          "@media (max-width: 520px)": { paddingInlineStart: "8px" },
          "@media (max-width: 380px)": { paddingInlineStart: "2px" },
        },
        switch: {
          "@media (max-width: 520px)": { flexDirection: "column", alignItems: "start", gap: "4px" },
        },
        code: { "@media (max-width: 1180px)": { display: "none" } },
      },
      components: {
        root: {
          insetInlineStart: "9%",
          bottom: "12px",
          paddingInlineStart: "18px",
          "@media (max-width: 520px)": { paddingInlineStart: "12px" },
        },
        code: { "@media (max-width: 380px)": { display: "none" } },
      },
      application: {
        root: {
          position: "static",
          display: "flex",
          paddingInline: "14px",
          "@media (max-width: 380px)": { paddingInline: "8px" },
          backgroundColor: tokens.color.text,
          color: tokens.color.paper,
        },
      },
    },
    on: {
      true: {},
      false: {
        root: { color: tokens.color.text },
        code: { opacity: 0.55 },
      },
    },
  },
  compoundVariants: [
    {
      layer: "application",
      on: false,
      css: {
        root: {
          backgroundColor: tokens.color.paper,
          color: tokens.color.text,
          outline: `2px dashed ${tokens.color.rule}`,
          outlineOffset: "-2px",
        },
      },
    },
  ],
});

/** The component stands where the three sheets meet. */
export const print = css({
  position: "absolute",
  insetInlineStart: "22%",
  top: "18%",
  width: "44%",
  display: "grid",
  gap: "14px",
  "@media (max-width: 520px)": { insetInlineStart: "21%", width: "54%" },
  "@media (max-width: 380px)": { insetInlineStart: "13%", width: "63%" },
});

/** Paper behind the component when the sheets around it leave none. */
export const paper = css({
  color: tokens.color.text,
  "& > *": { accentColor: accent.base },
});

export const caption = css({
  marginTop: "18px",
  color: tokens.color.muted,
  fontSize: "16px",
  maxWidth: "62ch",
  "& code": { color: tokens.color.text, fontSize: "13px" },
});
