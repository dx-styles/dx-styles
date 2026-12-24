// The styles that `rtl-mirror.test.ts` compares between the two directions: written ones and random
// ones, without `cascade`, with it, and as atoms. Runs in Node, in the global setup.
import { join } from "node:path";
import { pathToFileURL } from "node:url";

import { generateRtlStyles } from "../rtl-styles";
import { buildLibrary, module, type StyleBuild } from "../style-builds";
import { transformStyles } from "../wyw-transform";

export interface MirrorBuild {
  /** The class names of an element, by the name of its style. */
  readonly classes: Readonly<Record<string, string>>;
  readonly css: string;
}

export type MirrorCases = Readonly<Record<string, MirrorBuild>>;

const wide = `"@media (min-width: 600px)"`;

/** Styles in which each property has one side, so that atoms have an order for them too. */
const sides = `
const start = css({ $rtl: true, paddingLeft: "4px" });
const end = css({ $rtl: true, paddingRight: "9px", marginRight: "9px" });
const button = recipe({
  base: { $rtl: true, paddingLeft: "4px", marginRight: "3px", "&::before": { left: "2px" } },
  variants: {
    size: { sm: { $rtl: true, paddingLeft: "8px", ${wide}: { paddingRight: "10px" } } },
    tone: { quiet: { $rtl: true, marginRight: "5px", textAlign: "left" } },
  },
  compoundVariants: [{ size: "sm", tone: "quiet", css: { $rtl: true, marginRight: "14px", left: "1px" } }],
});
const card = slotRecipe({
  slots: ["root", "icon"],
  base: { root: { $rtl: true, paddingLeft: "4px" }, icon: { $rtl: true, marginRight: "6px" } },
  variants: { size: { lg: { root: { $rtl: true, paddingLeft: "8px" }, icon: { $rtl: true, marginRight: "12px" } } } },
});
const chip = defineParts("acme-chip", { root: { className: "d", states: ["near"] }, label: { states: ["on"] } }, {
  states: { near: { selector: ".d" }, on: { selector: ".h" } },
});
const wideChip = extendParts(chip, { acmeBadge: { states: ["on"] } });
const chipStyles = slotRecipe({
  parts: chip,
  base: { label: { $rtl: true, paddingLeft: "4px", [chip.label.is.on]: { left: "1px" } } },
  variants: { size: { sm: { label: { $rtl: true, paddingRight: "8px" } } }, tone: { loud: { label: { $rtl: true, marginLeft: "3px" } } } },
  compoundVariants: [{ size: "sm", tone: "loud", css: { label: { $rtl: true, marginLeft: "14px", [chip.label.is.on]: { left: "2px" } } } }],
});
const badge = recipe({
  part: wideChip.acmeBadge,
  base: { $rtl: true, left: "4px", [wideChip.acmeBadge.is.on]: { left: "2px" } },
  variants: { size: { sm: { $rtl: true, right: "9px" } } },
});
const sides = {
  "every side": css({ $rtl: true, left: 1, right: 2, marginLeft: 3, marginRight: 4, paddingLeft: 5, paddingRight: 6, textAlign: "left" }),
  "one side": start,
  "a side and a block side": css({ $rtl: true, left: 1, top: 2, marginTop: 3, marginRight: 4 }),
  "a shorthand and a side": css({ $rtl: true, margin: 1, marginLeft: 2, padding: 3, paddingRight: 4 }),
  "a side and the other side in @media": css({ $rtl: true, left: "8px", ${wide}: { right: "4px" } }),
  "a side in a state and the other side in @media": css({ $rtl: true, "&.h": { left: "8px" }, ${wide}: { "&.h": { right: "4px" } } }),
  "an !important side": css({ $rtl: true, left: "8px !important", ${wide}: { left: "4px !important" } }),
  "a pseudo-element": css({ $rtl: true, "&::before": { left: "3px", ${wide}: { right: "5px" } } }),
  "a child": css({ $rtl: true, "& .c": { marginLeft: "3px", textAlign: "left", ${wide}: { marginRight: "5px" } } }),
  "textAlign and center in @media": css({ $rtl: true, textAlign: "left", ${wide}: { textAlign: "center" } }),
  "a composed style": css(start, { $rtl: true, paddingRight: "6px" }),
  "two classes": cx(start, end),
  "two classes with the same side": cx(start, css({ $rtl: true, paddingLeft: "11px" })),
  "a recipe": button({ size: "sm" }),
  "a recipe with a compound variant, joined with a class": cx(button({ size: "sm", tone: "quiet" }), end),
  "a slot": card({ size: "lg" }).root,
  "another slot": card({ size: "lg" }).icon,
  "a state of a part": css({ $rtl: true, left: "8px", textAlign: "left", [chip.label.is.on]: { left: "4px", paddingRight: "9px" } }),
  "a state of a part, and out of it": css({ $rtl: true, [chip.label.is.on]: { marginLeft: "2px" }, [chip.label.not.on]: { marginLeft: "5px" } }),
  "a state of a part around the element": css({ $rtl: true, marginLeft: "8px", [\`\${chip.root.when.near} &\`]: { marginLeft: "2px" } }),
  "a slot recipe over parts, with a compound variant": chipStyles({ size: "sm", tone: "loud" }).label,
  "a recipe over a part of an extension": badge({ size: "sm" }),
};`;

/** Styles in which a shorthand or a logical property wins by its place, which atoms do not have. */
const shorthands = `
const later = css({ padding: "7px", margin: "8px" });
const field = recipe({
  base: { $rtl: true, paddingLeft: "4px", marginRight: "3px" },
  variants: { size: { lg: { paddingInline: "12px" }, sm: { marginInlineEnd: "2px" } }, tone: { loud: { margin: "1px" } } },
  compoundVariants: [{ size: "sm", tone: "loud", css: { paddingInlineStart: "6px" } }],
});
const shorthands = {
  "a side and a shorthand after it": css({ $rtl: true, paddingLeft: "8px", padding: "3px", marginLeft: "8px", marginInlineStart: "3px" }),
  "a side and a shorthand in @media": css({ $rtl: true, paddingLeft: "8px", ${wide}: { padding: "3px" } }),
  "a side and a shorthand with a variable": css({ $rtl: true, "--p": "3px", "&.h": { paddingLeft: "8px" }, ${wide}: { "&.h": { padding: "var(--p)" } } }),
  "a side in @media and in @supports": css({ $rtl: true, left: "8px", ${wide}: { left: "4px" }, "@supports (display: grid)": { right: "5px" } }),
  "a logical side in a weightless state": css({ $rtl: true, paddingRight: "8px", "&:where(.h)": { paddingInlineEnd: "4px" } }),
  "an !important side and the other side in @media": css({ $rtl: true, left: "8px !important", ${wide}: { right: "4px" } }),
  "a class with a shorthand, joined after": cx(end, later),
  "a class with a shorthand, joined before": cx(css({ margin: "1px 2px" }), css({ $rtl: true, marginLeft: "3px" })),
  "a recipe with a logical shorthand in a variant": field({ size: "lg" }),
  "a recipe with a logical side in a compound variant": field({ size: "sm", tone: "loud" }),
};`;

const builds: Readonly<Record<string, StyleBuild>> = {
  "as atoms": { output: "atomic" },
  "with cascade": { cascade: { layer: "acme" } },
  "without cascade": {},
};

export async function buildMirrorCases(root: string): Promise<MirrorCases> {
  const styles = generateRtlStyles(20261224, 80).map((style) => JSON.stringify({ $rtl: true, ...style }));
  const cases: Record<string, MirrorBuild> = {};

  for (const [title, options] of Object.entries(builds)) {
    const random: string[] = [];
    for (const [n, style] of styles.entries()) {
      // Not every random style has an order as atoms.
      const built =
        options.output === undefined ||
        (await transformStyles(`import { css } from "dx-styles";\nexport const a = css(${style});`, join(root, `random-${n}.ts`), {
          dxStyles: { ...options },
        }).then(() => true, () => false));
      if (built) random.push(`  "random style ${n}": css(${style}),`);
    }

    const name = `rtl-mirror-${title.replaceAll(" ", "-")}`;
    const { css } = await buildLibrary(root, name, {
      "index.ts": module(`import { cx } from "dx-styles";
${sides}
${options.output === undefined ? shorthands : "const shorthands = {};"}
const random = {
${random.join("\n")}
};
export const classes = { ...sides, ...shorthands, ...random };`),
    }, { ...options, cssMinify: false });
    // Recipes and joined classes give their class names at run time.
    const { classes } = (await import(/* @vite-ignore */ pathToFileURL(join(root, name, "dist/index.js")).href)) as Pick<MirrorBuild, "classes">;
    cases[title] = { classes, css: css.join("\n") };
  }

  return cases;
}
