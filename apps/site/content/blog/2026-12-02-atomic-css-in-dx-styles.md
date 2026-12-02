---
title: "Atomic CSS in dx-styles: a build option, and when to use it"
description: dx-styles can emit one shared class per declaration instead of one class per style. We measured both output models of dx-styles 1.7 on a public benchmark to see where each one wins.
date: 2026-12-02
---

dx-styles 1.6 added a second output model, and 1.7 makes it cheaper when the page renders. By default a style still becomes one class with all of its declarations. With one build option, `output: "atomic"`, every declaration becomes a shared class of its own, an atom, and every other style that sets the same property to the same value reuses it. You write styles the same way in both models; only the build output changes.

Atomic CSS is not new. StyleX, Panda and Compiled are built around it, and the usual pitch is that the stylesheet stops growing with the size of the application. That holds, but it is only part of the trade: the class names move into your JavaScript, the cascade needs rules of its own, and some styles cannot be expressed at all. Which model fits depends on what your application looks like, so we measured both on [our public benchmark](https://github.com/dx-styles/benchmarks) and wrote down where each one wins.

## The two models

Here is one style in both:

```ts
const button = css({ color: "red", padding: 4 });
```

```css
/* semantic (default) */
.button_bhhycyd { color: red; padding: 4px; }

/* atomic */
.dx-39_vtc9dhbe { color: red; }
.dx-9b_dfhgmh3l { padding: 4px; }
```

With `minifyClassNames: true`, `button` is the string `"dx-39_vtc9dhbe dx-9b_dfhgmh3l"` in the atomic model. A second style that sets `color: red` gets the same `dx-39_vtc9dhbe`, so the rule exists once in the CSS however many components use it.

You switch with a build option:

```ts
wyw({
  processors: {
    dxStyles: { output: "atomic", minifyClassNames: true },
  },
});
```

Without it, or with `output: "semantic"`, the CSS and the class names are the same as before the option existed. The runtime grows a little in both models, because `cx` now recognizes atoms.

## How the atomic model keeps the cascade

In semantic CSS, when two declarations set the same property on one element, the later one in the stylesheet wins. Atoms are shared between styles, so their order in the stylesheet means nothing: the same atom serves a style that wants it first and another that wants it last. dx-styles needs two things to make atoms behave like the styles you wrote.

The first is merging. `cx`, which recipes use too, keeps only the last atom of each property and condition, so `cx(base, active)` drops `base`'s color atom when `active` has one. That works only if every class string goes through `cx` (or `css(a, b)`, or a recipe). A template string that glues two class strings together keeps both atoms, and then the stylesheet order picks the winner by chance.

The second is ranking. Some conflicts are inside one style: a `:hover` color and an `:active` color, a `padding` and a `paddingTop`, a value inside `@media` and one outside it. dx-styles ranks atoms by fixed rules and writes the rank into the selector, repeating the atom's class:

```text
r = 1 + L + 4·A + 8·P
```

`L` is how deep the property sits under its shorthands (`padding` 0, `padding-top` 2), `A` is 1 inside `@media`, `@supports` or `@container`, and `P` ranks the pseudo-class (`:hover` 1 up to `:disabled` 4). So `:active` beats `:hover`, a declaration inside `@media` beats one outside it, and a longhand beats its shorthand, whatever order the rules end up in. The longest selector, a border-side longhand under `:disabled` inside `@media`, repeats its class 40 times. It compresses well, and it matters when you override atoms from outside (more on that below).

When the rules and your code disagree, dx-styles fails the build. If a style's result would depend on the order of its declarations, or would differ from what the semantic model gives, the error tells you how to rewrite it:

```ts
css({ paddingTop: 4, padding: 0 }); // error: a longhand wins over its shorthand
css({ padding: 0, paddingTop: 4 }); // fine

css({
  "@media (min-width: 40rem)": { gap: 8 },
  "@media (min-width: 64rem)": { gap: 16 },
}); // error: overlapping @media on one property

css({
  "@media (40rem <= width < 64rem)": { gap: 8 },
  "@media (width >= 64rem)": { gap: 16 },
}); // fine
```

The atomic model never ships a style that looks silently different from the semantic one, at least for the element the style is attached to. Rules that style other elements (`"& span"`, `"& > summary"`) are the documented exception: the build cannot see the DOM, so it cannot check them against those elements' own styles. [The docs](https://github.com/dx-styles/dx-styles/blob/main/docs/atomic-output.md#rules-that-style-other-elements) show the cases and a CSS-variable pattern that keeps both models equal.

The other atomic engines settle the same conflicts by a fixed sort and build anyway. In StyleX the [last style applied wins](https://stylexjs.com/docs/learn/styling-ui/using-styles/), and rules are ordered by [priority numbers](https://github.com/facebook/stylex/blob/b39a8c4/packages/@stylexjs/shared/src/utils/property-priorities.js) for pseudo-classes and at-rules. Panda puts [unconditional rules first, then selector-conditioned, then at-rule-conditioned](https://github.com/chakra-ui/panda/blob/af5cf02/crates/pandacss_stylesheet/src/sort.rs), with an opt-in lint rule for a shorthand next to its longhand. Compiled [ignores the order of properties in your source](https://github.com/atlassian-labs/compiled/blob/ae1c5cd/website/packages/docs/src/pages/shorthand.mdx) and sorts shorthands before longhands, with a lint rule that sorts them for you. Each of these is a reasonable design. dx-styles stops the build instead, because a cascade that silently differs from the code you wrote is the one difference that neither a code review nor a type check will catch.

## What we measured

The numbers come from [dx-styles/benchmarks](https://github.com/dx-styles/benchmarks), which builds generated scenes with each library written in its own idiom. Two scenes matter here.

The small scene is a design system: 104 tokens and 34 recipe families with 1,308 variants, rendered as one page of 3,642 elements. Its recipes take their values from the tokens and a few fixed sizes, so declarations repeat across variants, which is the case atoms are made for. Most elements get their class from a recipe call when the page renders. Every library builds it, and the [results](https://github.com/dx-styles/benchmarks/blob/main/results/2026-12-02-01-26-market.md) give build time, size, first paint and a render check for each.

The app scene puts an application on top of that design system: F feature components with their styles next to their code, tokens read through re-export barrels, and about 5.5 ordinary modules of logic per feature. Its JavaScript is mostly that logic, about 8 MB raw at 2,000 features. For this post the scene got two parameters:

- V, the share of a feature's declarations that take a value no other declaration in the scene has. At 0, every value comes from the design system's tokens, so most declarations repeat across features: the best case for atoms. At 50%, half of them are one-off values, each of which becomes an atom that no other style shares. Real one-off values repeat now and then, so a given V is a slightly pessimistic version of an application with that many ad hoc values.
- B, the share of feature rules that set one property (a padding, the gap or the font size) under two non-overlapping width ranges with `@media`.

The size sweep builds dx-styles 1.7.0 in both models from 250 to 2,000 features, at four levels of V and two of B. The two models share one configuration (`minifyClassNames: true`, no prefixer, Vite 8.3.5 and its default CSS minifier); only `output` differs. Sizes do not depend on the machine, so one build per point is enough. At every level the atomic build renders like the semantic one: Chromium compares the computed styles of every element, at rest and in its `:hover`, `:focus-visible`, `:active` and `:disabled` states, at 1,000 features and, for the responsive levels, at three window widths. None of the [27 comparisons](https://github.com/dx-styles/benchmarks/blob/main/results/2026-12-01-08-10-sweep.md) found a difference.

## Size

With every value taken from the design tokens (V = 0), the atomic stylesheet stops growing after the first few hundred features, because almost every new declaration already has an atom. The semantic stylesheet grows with every feature.

<figure class="chart">
<svg viewBox="0 0 600 340" width="100%" role="img" aria-labelledby="css-chart-title css-chart-desc" style="display:block;max-width:680px;height:auto;font-family:system-ui,sans-serif">
<title id="css-chart-title">Style bytes by number of features, gzip</title>
<desc id="css-chart-desc">Line chart, three series, 250 to 2,000 features, all values in KB of gzip. Semantic CSS: 31.7, 45.3, 56.4, 70.0, 81.3, 94.7, 105.8, 119.3. Atomic CSS plus the JavaScript the atomic build adds: 20.7, 30.3, 39.4, 50.2, 59.8, 69.0, 77.6, 86.4. Atomic CSS alone: 7.6, 7.6, 7.7, 7.6, 7.7, 7.7, 7.7, 7.6. The semantic CSS grows with every feature, the atomic CSS stays flat, and the added JavaScript keeps the atomic total below the semantic CSS by a gap that widens from 11.0 to 33.0 KB.</desc>
<g font-size="13" fill="#cdd3e6">
<line x1="40" y1="18" x2="62" y2="18" stroke="#3987e5" stroke-width="2"/><circle cx="51" cy="18" r="4.5" fill="#3987e5" stroke="#080a12" stroke-width="2"/>
<text x="68" y="22">Semantic CSS</text>
<line x1="172.8" y1="18" x2="194.8" y2="18" stroke="#d95926" stroke-width="2"/><circle cx="183.8" cy="18" r="4.5" fill="#d95926" stroke="#080a12" stroke-width="2"/>
<text x="200.8" y="22">Atomic CSS + added JS</text>
<line x1="367.70000000000005" y1="18" x2="389.70000000000005" y2="18" stroke="#199e70" stroke-width="2"/><circle cx="378.70000000000005" cy="18" r="4.5" fill="#199e70" stroke="#080a12" stroke-width="2"/>
<text x="395.70000000000005" y="22">Atomic CSS</text>
</g>
<g stroke="#1c2233" stroke-width="1">
<line x1="64" y1="284.0" x2="520" y2="284.0" stroke="#2a3350" stroke-width="1"/>
<line x1="64" y1="212.6" x2="520" y2="212.6" stroke="#1c2233" stroke-width="1"/>
<line x1="64" y1="141.2" x2="520" y2="141.2" stroke="#1c2233" stroke-width="1"/>
<line x1="64" y1="69.8" x2="520" y2="69.8" stroke="#1c2233" stroke-width="1"/>
</g>
<g font-size="13" fill="#9aa3c0" text-anchor="end">
<text x="56" y="288.0">0</text>
<text x="56" y="216.6">40</text>
<text x="56" y="145.2">80</text>
<text x="56" y="73.8">120 KB</text>
</g>
<g font-size="13" fill="#9aa3c0" text-anchor="middle">
<text x="64.0" y="304">250</text>
<text x="129.1" y="304">500</text>
<text x="194.3" y="304">750</text>
<text x="259.4" y="304">1,000</text>
<text x="324.6" y="304">1,250</text>
<text x="389.7" y="304">1,500</text>
<text x="454.9" y="304">1,750</text>
<text x="520.0" y="304">2,000</text>
<text x="292" y="328" fill="#5a627a">features · app scene, V = 0, B = 0 · dx-styles 1.7.0, gzip</text></g>
<polyline points="64.0,227.4 129.1,203.2 194.3,183.4 259.4,159.0 324.6,138.9 389.7,115.0 454.9,95.2 520.0,71.0" fill="none" stroke="#3987e5" stroke-width="2" stroke-linejoin="round"/>
<polyline points="64.0,247.1 129.1,230.0 194.3,213.7 259.4,194.4 324.6,177.4 389.7,160.9 454.9,145.5 520.0,129.9" fill="none" stroke="#d95926" stroke-width="2" stroke-linejoin="round"/>
<polyline points="64.0,270.5 129.1,270.4 194.3,270.3 259.4,270.4 324.6,270.2 389.7,270.3 454.9,270.3 520.0,270.4" fill="none" stroke="#199e70" stroke-width="2" stroke-linejoin="round"/>
<g fill="#3987e5" stroke="#080a12" stroke-width="2">
<circle cx="64.0" cy="227.4" r="4.5"><title>Semantic CSS, 250 features: 31.7 KB</title></circle>
<circle cx="129.1" cy="203.2" r="4.5"><title>Semantic CSS, 500 features: 45.3 KB</title></circle>
<circle cx="194.3" cy="183.4" r="4.5"><title>Semantic CSS, 750 features: 56.4 KB</title></circle>
<circle cx="259.4" cy="159.0" r="4.5"><title>Semantic CSS, 1,000 features: 70.0 KB</title></circle>
<circle cx="324.6" cy="138.9" r="4.5"><title>Semantic CSS, 1,250 features: 81.3 KB</title></circle>
<circle cx="389.7" cy="115.0" r="4.5"><title>Semantic CSS, 1,500 features: 94.7 KB</title></circle>
<circle cx="454.9" cy="95.2" r="4.5"><title>Semantic CSS, 1,750 features: 105.8 KB</title></circle>
<circle cx="520.0" cy="71.0" r="4.5"><title>Semantic CSS, 2,000 features: 119.3 KB</title></circle>
</g>
<g fill="#d95926" stroke="#080a12" stroke-width="2">
<circle cx="64.0" cy="247.1" r="4.5"><title>Atomic CSS plus added JavaScript, 250 features: 20.7 KB</title></circle>
<circle cx="129.1" cy="230.0" r="4.5"><title>Atomic CSS plus added JavaScript, 500 features: 30.3 KB</title></circle>
<circle cx="194.3" cy="213.7" r="4.5"><title>Atomic CSS plus added JavaScript, 750 features: 39.4 KB</title></circle>
<circle cx="259.4" cy="194.4" r="4.5"><title>Atomic CSS plus added JavaScript, 1,000 features: 50.2 KB</title></circle>
<circle cx="324.6" cy="177.4" r="4.5"><title>Atomic CSS plus added JavaScript, 1,250 features: 59.8 KB</title></circle>
<circle cx="389.7" cy="160.9" r="4.5"><title>Atomic CSS plus added JavaScript, 1,500 features: 69.0 KB</title></circle>
<circle cx="454.9" cy="145.5" r="4.5"><title>Atomic CSS plus added JavaScript, 1,750 features: 77.6 KB</title></circle>
<circle cx="520.0" cy="129.9" r="4.5"><title>Atomic CSS plus added JavaScript, 2,000 features: 86.4 KB</title></circle>
</g>
<g fill="#199e70" stroke="#080a12" stroke-width="2">
<circle cx="64.0" cy="270.5" r="4.5"><title>Atomic CSS, 250 features: 7.6 KB</title></circle>
<circle cx="129.1" cy="270.4" r="4.5"><title>Atomic CSS, 500 features: 7.6 KB</title></circle>
<circle cx="194.3" cy="270.3" r="4.5"><title>Atomic CSS, 750 features: 7.7 KB</title></circle>
<circle cx="259.4" cy="270.4" r="4.5"><title>Atomic CSS, 1,000 features: 7.6 KB</title></circle>
<circle cx="324.6" cy="270.2" r="4.5"><title>Atomic CSS, 1,250 features: 7.7 KB</title></circle>
<circle cx="389.7" cy="270.3" r="4.5"><title>Atomic CSS, 1,500 features: 7.7 KB</title></circle>
<circle cx="454.9" cy="270.3" r="4.5"><title>Atomic CSS, 1,750 features: 7.7 KB</title></circle>
<circle cx="520.0" cy="270.4" r="4.5"><title>Atomic CSS, 2,000 features: 7.6 KB</title></circle>
</g>
<g font-size="13" fill="#cdd3e6">
<text x="530" y="75.0">119.3 KB</text>
<text x="530" y="133.9">86.4 KB</text>
<text x="530" y="274.4">7.6 KB</text>
</g>
</svg>
</figure>

The class names have to go somewhere, though. Every element carries a string of atoms instead of one class name, and those strings live in your JavaScript. The middle line in the chart adds that JavaScript to the atomic CSS: it takes back part of the saving, and the atomic build still comes out smaller. Brotli compresses the repeated atom names much better than gzip, so under brotli the net saving is about twice as large. The rest of the bundle is the same in both builds, so every difference here comes from styles.

The best case holds only while values repeat. A one-off value becomes an atom that no other style shares, and its class name still travels in the JavaScript. Here is the app scene at 2,000 features; the two total columns are the atomic build minus the semantic one, CSS and JavaScript together:

| One-off values (V) | Atomic CSS, gzip | Semantic CSS, gzip | Total, gzip | Total, brotli |
| --: | --: | --: | --: | --: |
| 0% | 7.6 KB | 119.3 KB | −33.0 KB | −65.9 KB |
| 10% | 41.2 KB | 131.5 KB | +4.1 KB | −33.3 KB |
| 25% | 90.4 KB | 144.8 KB | +61.7 KB | +10.8 KB |
| 50% | 177.5 KB | 163.5 KB | +163.7 KB | +89.7 KB |

Under gzip the atomic build loses its lead when about one value in ten is one-off, under brotli when about one in four is. With half of the values one-off, even the atomic stylesheet is larger than the semantic one, because each such value needs a selector of its own instead of sharing one with the rest of its style. Brotli results on a bundle this large also jump by a few kilobytes from one size to the next, so read the brotli column as a trend.

The size of the application moves the break-even too. With one value in ten one-off, the atomic build is ahead in a small application and falls behind as it grows:

<figure class="chart">
<svg viewBox="0 0 600 340" width="100%" role="img" aria-labelledby="net-chart-title net-chart-desc" style="display:block;max-width:680px;height:auto;font-family:system-ui,sans-serif">
<title id="net-chart-title">Atomic minus semantic, all assets, gzip</title>
<desc id="net-chart-desc">Line chart, four series, net difference in gzip KB of the atomic build against the semantic one (negative means the atomic build is smaller), 250 to 2,000 features. V = 0%: −11.0, −15.0, −17.0, −19.8, −21.5, −25.7, −28.2, −33.0. V = 10%: −6.9, −5.0, −2.8, −0.3, +1.7, +2.6, +4.4, +4.1. V = 25%: −0.1, +8.9, +17.0, +27.9, +36.4, +44.9, +53.5, +61.7. V = 50%: +11.1, +33.4, +54.3, +79.1, +98.8, +121.3, +141.7, +163.7. With token values only the atomic build stays smaller at every size; with 10% one−off values it breaks even around 1,000 features; with 25% and 50% it is larger.</desc>
<g font-size="13" fill="#cdd3e6">
<line x1="40" y1="18" x2="62" y2="18" stroke="#1c5cab" stroke-width="2"/><circle cx="51" cy="18" r="4.5" fill="#1c5cab" stroke="#080a12" stroke-width="2"/>
<text x="68" y="22">V = 0%</text>
<line x1="131.4" y1="18" x2="153.4" y2="18" stroke="#2a78d6" stroke-width="2"/><circle cx="142.4" cy="18" r="4.5" fill="#2a78d6" stroke="#080a12" stroke-width="2"/>
<text x="159.4" y="22">V = 10%</text>
<line x1="229.70000000000002" y1="18" x2="251.70000000000002" y2="18" stroke="#5598e7" stroke-width="2"/><circle cx="240.70000000000002" cy="18" r="4.5" fill="#5598e7" stroke="#080a12" stroke-width="2"/>
<text x="257.70000000000005" y="22">V = 25%</text>
<line x1="328.0" y1="18" x2="350.0" y2="18" stroke="#86b6ef" stroke-width="2"/><circle cx="339.0" cy="18" r="4.5" fill="#86b6ef" stroke="#080a12" stroke-width="2"/>
<text x="356.0" y="22">V = 50%</text>
</g>
<g stroke="#1c2233" stroke-width="1">
<line x1="64" y1="284.0" x2="440" y2="284.0" stroke="#1c2233" stroke-width="1"/>
<line x1="64" y1="232.4" x2="440" y2="232.4" stroke="#2a3350" stroke-width="1.5"/>
<line x1="64" y1="180.9" x2="440" y2="180.9" stroke="#1c2233" stroke-width="1"/>
<line x1="64" y1="129.3" x2="440" y2="129.3" stroke="#1c2233" stroke-width="1"/>
<line x1="64" y1="77.8" x2="440" y2="77.8" stroke="#1c2233" stroke-width="1"/>
</g>
<g font-size="13" fill="#9aa3c0" text-anchor="end">
<text x="56" y="288.0">−50</text>
<text x="56" y="236.4">0</text>
<text x="56" y="184.9">+50</text>
<text x="56" y="133.3">+100</text>
<text x="56" y="81.8">+150 KB</text>
</g>
<g font-size="13" fill="#9aa3c0" text-anchor="middle">
<text x="64.0" y="304">250</text>
<text x="117.7" y="304">500</text>
<text x="171.4" y="304">750</text>
<text x="225.1" y="304">1,000</text>
<text x="278.9" y="304">1,250</text>
<text x="332.6" y="304">1,500</text>
<text x="386.3" y="304">1,750</text>
<text x="440.0" y="304">2,000</text>
<text x="252" y="328" fill="#5a627a">features · app scene, B = 0 · below zero the atomic build is smaller</text></g>
<polyline points="64.0,243.8 117.7,247.9 171.4,250.0 225.1,252.9 278.9,254.7 332.6,259.0 386.3,261.6 440.0,266.5" fill="none" stroke="#1c5cab" stroke-width="2" stroke-linejoin="round"/>
<polyline points="64.0,239.5 117.7,237.6 171.4,235.3 225.1,232.7 278.9,230.7 332.6,229.7 386.3,227.9 440.0,228.2" fill="none" stroke="#2a78d6" stroke-width="2" stroke-linejoin="round"/>
<polyline points="64.0,232.6 117.7,223.3 171.4,214.9 225.1,203.7 278.9,194.9 332.6,186.2 386.3,177.3 440.0,168.8" fill="none" stroke="#5598e7" stroke-width="2" stroke-linejoin="round"/>
<polyline points="64.0,221.0 117.7,198.0 171.4,176.5 225.1,150.9 278.9,130.6 332.6,107.3 386.3,86.3 440.0,63.6" fill="none" stroke="#86b6ef" stroke-width="2" stroke-linejoin="round"/>
<g fill="#1c5cab" stroke="#080a12" stroke-width="2">
<circle cx="64.0" cy="243.8" r="4.5"><title>One-off values 0%, 250 features: −11.0 KB</title></circle>
<circle cx="117.7" cy="247.9" r="4.5"><title>One-off values 0%, 500 features: −15.0 KB</title></circle>
<circle cx="171.4" cy="250.0" r="4.5"><title>One-off values 0%, 750 features: −17.0 KB</title></circle>
<circle cx="225.1" cy="252.9" r="4.5"><title>One-off values 0%, 1,000 features: −19.8 KB</title></circle>
<circle cx="278.9" cy="254.7" r="4.5"><title>One-off values 0%, 1,250 features: −21.5 KB</title></circle>
<circle cx="332.6" cy="259.0" r="4.5"><title>One-off values 0%, 1,500 features: −25.7 KB</title></circle>
<circle cx="386.3" cy="261.6" r="4.5"><title>One-off values 0%, 1,750 features: −28.2 KB</title></circle>
<circle cx="440.0" cy="266.5" r="4.5"><title>One-off values 0%, 2,000 features: −33.0 KB</title></circle>
</g>
<g fill="#2a78d6" stroke="#080a12" stroke-width="2">
<circle cx="64.0" cy="239.5" r="4.5"><title>One-off values 10%, 250 features: −6.9 KB</title></circle>
<circle cx="117.7" cy="237.6" r="4.5"><title>One-off values 10%, 500 features: −5.0 KB</title></circle>
<circle cx="171.4" cy="235.3" r="4.5"><title>One-off values 10%, 750 features: −2.8 KB</title></circle>
<circle cx="225.1" cy="232.7" r="4.5"><title>One-off values 10%, 1,000 features: −0.3 KB</title></circle>
<circle cx="278.9" cy="230.7" r="4.5"><title>One-off values 10%, 1,250 features: +1.7 KB</title></circle>
<circle cx="332.6" cy="229.7" r="4.5"><title>One-off values 10%, 1,500 features: +2.6 KB</title></circle>
<circle cx="386.3" cy="227.9" r="4.5"><title>One-off values 10%, 1,750 features: +4.4 KB</title></circle>
<circle cx="440.0" cy="228.2" r="4.5"><title>One-off values 10%, 2,000 features: +4.1 KB</title></circle>
</g>
<g fill="#5598e7" stroke="#080a12" stroke-width="2">
<circle cx="64.0" cy="232.6" r="4.5"><title>One-off values 25%, 250 features: −0.1 KB</title></circle>
<circle cx="117.7" cy="223.3" r="4.5"><title>One-off values 25%, 500 features: +8.9 KB</title></circle>
<circle cx="171.4" cy="214.9" r="4.5"><title>One-off values 25%, 750 features: +17.0 KB</title></circle>
<circle cx="225.1" cy="203.7" r="4.5"><title>One-off values 25%, 1,000 features: +27.9 KB</title></circle>
<circle cx="278.9" cy="194.9" r="4.5"><title>One-off values 25%, 1,250 features: +36.4 KB</title></circle>
<circle cx="332.6" cy="186.2" r="4.5"><title>One-off values 25%, 1,500 features: +44.9 KB</title></circle>
<circle cx="386.3" cy="177.3" r="4.5"><title>One-off values 25%, 1,750 features: +53.5 KB</title></circle>
<circle cx="440.0" cy="168.8" r="4.5"><title>One-off values 25%, 2,000 features: +61.7 KB</title></circle>
</g>
<g fill="#86b6ef" stroke="#080a12" stroke-width="2">
<circle cx="64.0" cy="221.0" r="4.5"><title>One-off values 50%, 250 features: +11.1 KB</title></circle>
<circle cx="117.7" cy="198.0" r="4.5"><title>One-off values 50%, 500 features: +33.4 KB</title></circle>
<circle cx="171.4" cy="176.5" r="4.5"><title>One-off values 50%, 750 features: +54.3 KB</title></circle>
<circle cx="225.1" cy="150.9" r="4.5"><title>One-off values 50%, 1,000 features: +79.1 KB</title></circle>
<circle cx="278.9" cy="130.6" r="4.5"><title>One-off values 50%, 1,250 features: +98.8 KB</title></circle>
<circle cx="332.6" cy="107.3" r="4.5"><title>One-off values 50%, 1,500 features: +121.3 KB</title></circle>
<circle cx="386.3" cy="86.3" r="4.5"><title>One-off values 50%, 1,750 features: +141.7 KB</title></circle>
<circle cx="440.0" cy="63.6" r="4.5"><title>One-off values 50%, 2,000 features: +163.7 KB</title></circle>
</g>
<g font-size="13" fill="#cdd3e6">
<text x="450" y="67.6">V = 50%: +163.7 KB</text>
<text x="450" y="172.8">V = 25%: +61.7 KB</text>
<text x="450" y="232.2">V = 10%: +4.1 KB</text>
<text x="450" y="270.5">V = 0%: −33.0 KB</text>
</g>
</svg>
</figure>

## Deploys and caching

A stylesheet shipped as one file is invalidated for every visitor by any change to it, in either model. In the sweep the CSS file changed at every step in both models, even where the atomic build gained no new atom: atoms come out in module order, so new modules move existing ones. The models differ in how much of the file changes:

| Change in the app scene at 2,000 features | Semantic CSS | Atomic CSS |
| --- | --- | --- |
| one value changed to another token value | one rule replaced | the same file, byte for byte |
| one feature added | 3 new rules | no new atom at V = 0, one at V = 25%; the file changes anyway |
| 250 features added, token values only | 1,448 new rules | 1 new atom |
| 250 features added, 10% one-off values | 1,448 new rules | 318 new atoms |
| 250 features added, 50% one-off values | 1,448 new rules | 1,656 new atoms |

So the atomic stylesheet survives edits to existing components that stay within your tokens, and does not survive new components. If your deploys mostly tweak existing screens, returning visitors keep the cached CSS; if they mostly add screens, both models invalidate it just as often.

## Responsive rules and the minifier

At B = 25%, a quarter of the feature rules set a padding, the gap or the font size under two width ranges, and the CSS minifier decides what the atomic build costs. lightningcss, Vite's default, keeps every copy of an atom that a feature module repeats inside `@media`, so the atomic stylesheet grows with every feature again. esbuild merges the copies, and the stylesheet stays flat:

| Atomic build, 2,000 features, B = 25% | lightningcss | esbuild |
| --- | --: | --: |
| CSS, raw | 444 KB | 95 KB |
| CSS, gzip | 14.5 KB | 8.2 KB |
| Total against the semantic build, gzip | −30.1 KB | −35.3 KB |

Gzip hides most of the duplication, but the browser parses the raw bytes. With atoms and media queries in Vite, set `build.cssMinify: "esbuild"`.

The scene writes its ranges so that they do not overlap, as the atomic model requires: two `min-width` queries on one property, the usual mobile-first cascade, fail the build and have to be written as ranges (the example near the top of this post). That is a rewrite to plan for in a codebase that relies on overlapping breakpoints.

## Build time and first paint

Atoms cost build time: the atomic pass splits every style into atoms and checks that no result depends on their order. Warm builds, median of 7 rounds:

| Warm build | Small scene | App scene, 2,000 features |
| --- | --: | --: |
| semantic | 0.62 s | 9.68 s |
| atomic | 0.89 s | 10.28 s |
| difference | +0.27 s | +0.60 s (6.2%) |

Two identical semantic builds in each run differed by less than 1%, so the difference is the atomic pass and not noise. Cold builds and the other libraries are in the results of the [small scene](https://github.com/dx-styles/benchmarks/blob/main/results/2026-12-02-01-26-market.md) and the [app scene](https://github.com/dx-styles/benchmarks/blob/main/results/2026-12-02-02-12-app.md).

In 1.6 the atomic page also painted later than the semantic one, although it ships about as much JavaScript as StyleX. First paint in Chromium on the small scene, median of 10 loads:

| dx-styles | Semantic | Atomic | StyleX |
| --- | --: | --: | --: |
| 1.6 ([run of November 23](https://github.com/dx-styles/benchmarks/blob/main/results/2026-11-23-19-12-market.md)) | 148 ms | 166 ms | 152 ms |
| 1.7 ([run of December 2](https://github.com/dx-styles/benchmarks/blob/main/results/2026-12-02-01-26-market.md)) | 152 ms | 160 ms | 156 ms |

The time went into recipe calls. A recipe joins its base and variant classes with `cx`, and with atoms that join has to keep the last atom of every property, so it splits a dozen or two atom names per call where the semantic build joins two class names. A profile of the first load put the extra script time in `cx`, and on the small scene it was often just enough to push the first paint to the next frame.

dx-styles 1.7 makes that join cheaper: a recipe parses each of its class strings once and reuses the result, and `cx` reads the key of each atom once instead of twice. The joined class names are the same as before. The gap shrank by more than half, and the atomic page now paints about where StyleX does. What is left is the joining itself, which still costs more with atoms, and the larger JavaScript. Compare within a row: the second run was a few milliseconds slower for most libraries.

## Next to other atomic engines

On the small scene all four atomic builds come out smaller than semantic dx-styles:

| Build | Warm build, s | Total gzip, KB | CSS gzip, KB | First paint, ms | Renders like semantic dx-styles |
| --- | --: | --: | --: | --: | --- |
| dx-styles 1.7.0, semantic | 0.62 | 99.6 | 19.6 | 152 | |
| dx-styles 1.7.0, atomic | 0.89 | 90.0 | 6.2 | 160 | yes |
| StyleX 0.19.1 | 1.90 | 89.5 | 5.4 | 156 | yes |
| Panda 2.4.0 | 0.22 | 93.8 | 4.2 | 176 | yes |
| Compiled 2.0.0 | 5.21 | 88.7 | 5.1 | 156 | no, 5 elements |

Compiled's default class hash gives two different declarations the same class, a [known issue](https://github.com/atlassian-labs/compiled/issues/1423) we described in [the previous post](https://dx-styles.dev/blog/dx-styles-1-5-build-time/). With its `collisionResistantHash` option it renders like the rest, at 90.1 KB gzip ([diagnostics](https://github.com/dx-styles/benchmarks/blob/main/results/2026-12-02-01-35-diag.md)).

At 2,000 features in the app scene:

| Build | Warm build, s | Total gzip, KB | CSS gzip, KB | Renders like semantic dx-styles |
| --- | --: | --: | --: | --- |
| dx-styles 1.7.0, semantic | 9.68 | 1,023.1 | 119.3 | |
| dx-styles 1.7.0, atomic | 10.28 | 990.2 | 7.6 | yes |
| StyleX 0.19.1 | 10.72 | 931.3 | 6.8 | yes |
| Panda 2.4.0 | 3.32 | 981.6 | 5.1 | yes |
| Compiled 2.0.0 | 33.58 | 935.5 | 6.2 | no, 243 elements |

Here StyleX and Compiled come out smaller than atomic dx-styles. The stylesheets are about the same size; the difference is in the JavaScript. The StyleX and dx-styles bundles carry the same number of class references, but a StyleX class name is half as long as a dx-styles atom name (`dx-0v_ntop8sce`). Panda builds about three times faster than dx-styles and StyleX. Compiled renders differently the 243 elements whose colors hit its hash collision.

First paint is left out of this table because on this scene it moved between runs by more than the libraries differ from each other: the same dx-styles 1.6.0 bundle painted at 524 ms in [one run](https://github.com/dx-styles/benchmarks/blob/main/results/2026-11-23-19-57-app.md) and at 558 ms in [the next](https://github.com/dx-styles/benchmarks/blob/main/results/2026-12-02-02-12-app.md).

## When to choose which

The sizes above come from one generated scene, so treat them as directions rather than thresholds. The setting is one line, and the reliable answer is to build your own application both ways and compare.

| If your application… | Fits better | From the measurements |
| --- | --- | --- |
| takes nearly every value from design tokens | atomic | at 2,000 features the CSS stays at 7.6 KB and the total is 33 KB smaller under gzip, 66 KB under brotli |
| has many one-off values | semantic | under gzip atomic is behind from about 10% one-off values, under brotli from about 25% |
| is small | either | at 250 features the two totals stay within 11 KB gzip of each other at every level of one-off values |
| ships mostly edits to existing screens | atomic | a changed value leaves the atomic CSS file byte for byte the same |
| ships mostly new screens | either | a new feature changes the CSS file in both models |
| uses `@media` and Vite's default minifier | semantic, or atomic with `build.cssMinify: "esbuild"` | lightningcss keeps repeated atoms: 444 KB raw against 95 KB |
| needs the fastest build | semantic | the atomic pass adds 0.27 s on the small scene and 6.2% on the app scene |
| renders many recipe-styled elements at once | either | on a page of 3,642 elements the atomic build paints 8 ms after the semantic one and 4 ms after StyleX |
| is a library | semantic | class names are a stable contract for consumers |
| is overridden by other CSS, layered or not | semantic | an atom repeats its class up to 40 times and wins over any layer; the semantic build can put its own rules in a layer |
| uses `:has(&)`, `@layer` or `@scope` inside styles, overlapping breakpoints, or rules that style other elements | semantic, or rewrite first | these fail the atomic build or fall outside its checks |

## What the atomic model costs

- Class names move into your JavaScript. Each element carries a string of atoms instead of one class, so part of the CSS saving comes back as JavaScript, and recipe calls do more work when the page renders.
- Some styles become build errors: declarations whose result depends on their order, overlapping `@media` on one property, a physical and a flow-relative property of one level (`marginTop` next to `marginInlineStart`), selectors that do not select the styled element (`:has(&)`, `:is(&, .card)`), and `@layer` or `@scope` inside a style. Each error names a rewrite, but a large codebase may need a pass before it builds.
- Overriding from outside is harder. An atom repeats its class up to 40 times, so external CSS beats it only with a higher specificity. CSS inside `@layer` always loses. The docs list three ways that work: a CSS variable the style reads, another dx-styles style merged with `cx`, or `!important` as a last resort. The semantic model got an easier way in 1.7: with the [`layer` option](https://github.com/dx-styles/dx-styles/blob/main/docs/wyw-integration.md#cascade-layer) its rules go into a cascade layer, and unlayered application styles override them whatever their specificity. The atomic build fails with that option, because atoms stay outside layers.
- Devtools show atoms. With `minifyClassNames: false` every class string also carries a label, the class name the semantic model would give (`button_bhhycyd__tone-accent`), and `bun run explain` lists every style that uses an atom. With `minifyClassNames: true`, which is what you ship, there is no label.
- The minifier matters. lightningcss, Vite's default CSS minifier, keeps repeated atoms inside `@media`; esbuild and cssnano remove them.
- CSS code splitting copies atoms. Each CSS chunk carries every atom it needs, so atoms shared by several routes are repeated in their chunks.
- Libraries should stay semantic. Their class names are a stable contract for consumers. On one page, a semantic library and an atomic application meet through ordinary specificity and stylesheet order, as any two stylesheets do.

## Turning it on

Update dx-styles and your wyw-in-js integration together:

```sh
npm install dx-styles@^1.7.0
npm install -D @wyw-in-js/vite@2.7.2
```

Then set `output: "atomic"` in the `dxStyles` processor options and build. If the build fails, the error names the file, the style, both declarations and a rewrite; [the atomic output guide](https://github.com/dx-styles/dx-styles/blob/main/docs/atomic-output.md) covers every case, including how to order a recipe base against its variants and how to turn a mobile-first `min-width` cascade into ranges. Join class strings with `cx`, not template strings. Ship with `minifyClassNames: true`, and if your styles use `@media`, consider `build.cssMinify: "esbuild"` in Vite.

Since 1.6, dx-styles requires wyw-in-js 2.7.2, which moves `minimatch` to a release with a fix for a denial-of-service advisory.

---

*Anton Evzhakov maintains Linaria and is the author of wyw-in-js, the zero-runtime engine behind Linaria and MUI's Pigment CSS. He builds dx-styles.*
