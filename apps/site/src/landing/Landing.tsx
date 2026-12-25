import { cx } from "dx-styles";
import type { ReactNode } from "react";

import { CodeBlock } from "../components/CodeBlock";
import { Footer } from "../components/Footer";
import { Header } from "../components/Header";
import { COMPARISON_URL, STARTER_NEXT_URL, STARTER_VITE_URL, WYW_URL } from "../links";
import { PostCards, type PostSummary } from "../pages/PostCards";
import { Separation } from "../separation/Separation";
import { band, heading, keep, lead, textLink, wrap } from "../styles/layout.styles";
import {
  darkLink,
  feature,
  features,
  flow,
  hero,
  library,
  newBand,
  news,
  start,
  toolbox,
} from "./Landing.styles";
import * as samples from "./samples";

type FeatureInk = "blue" | "key" | "pink" | "yellow";

interface Feature {
  readonly ink: FeatureInk;
  readonly title: string;
  readonly body: ReactNode;
  readonly more: readonly [label: string, href: string];
  readonly code: readonly (readonly [source: string, language: string])[];
}

const FEATURES: readonly Feature[] = [
  {
    ink: "blue",
    title: "One order, whatever loads first",
    body: (
      <>
        <code>cascade</code> puts a library’s CSS into a layer of its own, with tokens below themes
        and themes below components. Code splitting and lazy routes can’t reorder them, and CSS that
        the application writes outside a layer wins over all three.
      </>
    ),
    more: ["The cascade option", "/docs/wyw-integration/#the-cascade-option"],
    code: [
      [samples.CASCADE, "ts"],
      [samples.CASCADE_CSS, "css"],
    ],
  },
  {
    ink: "pink",
    title: "Public parts and their states",
    body: (
      <>
        <code>defineParts()</code> names the elements of a component and the states they show. The
        library styles with the same typed object that an application restyles with, so a state that
        doesn’t exist doesn’t compile.
      </>
    ),
    more: ["Parts and states", "/docs/parts/"],
    code: [[samples.PARTS, "ts"]],
  },
  {
    ink: "blue",
    title: "Variants that plain CSS can select",
    body: (
      <>
        A recipe can put the chosen variants on the element as attributes. An application then
        changes only the small popup, in its own stylesheet, without a wrapper or a new prop.
      </>
    ),
    more: ["Variants as attributes", "/docs/parts/#variants-as-attributes"],
    code: [
      [samples.VARIANTS, "ts"],
      [samples.VARIANTS_CSS, "css"],
    ],
  },
  {
    ink: "yellow",
    title: "Themes on any selector",
    body: (
      <>
        <code>createGlobalTheme()</code> writes defaults on <code>:root</code> and themes that an
        attribute or a media query switches. The light and dark versions of this site are made with
        it.
      </>
    ),
    more: ["Global themes", "/docs/tokens-and-themes/#global-themes"],
    code: [[samples.THEMES, "ts"]],
  },
  {
    ink: "key",
    title: "A file that says what is public",
    body: (
      <>
        The styling manifest lists the public parts, states, variants, custom properties and themes
        of a library as JSON. Commit it, and a review shows every name that a change adds, renames
        or drops.
      </>
    ),
    more: ["Styling manifest", "/docs/manifest/"],
    code: [[samples.MANIFEST, "json"]],
  },
  {
    ink: "key",
    title: "A warning when the page is out of order",
    body: (
      <>
        A wrong layer order breaks a page without an error. In development{" "}
        <code>checkCascade()</code> reads the page’s stylesheets and prints the exact line to add.
      </>
    ),
    more: ["Diagnostics", "/docs/diagnostics/"],
    code: [[samples.CHECK, "text"]],
  },
];

interface LibraryFunction {
  readonly name: string;
  readonly body: string;
  readonly more: readonly [label: string, href: string];
  readonly code: string;
  readonly language?: string;
}

const LIBRARY: readonly LibraryFunction[] = [
  {
    name: "css()",
    body: "The styles of one element. Selectors and at-rules nest, and a style can start from another one.",
    more: ["Authoring styles", "/docs/authoring/"],
    code: samples.CSS,
  },
  {
    name: "recipe()",
    body: "An element with variants, such as size or tone, with defaults and with styles for a combination of variants. A value that the recipe doesn’t have is a type error.",
    more: ["Recipes", "/docs/recipes/"],
    code: samples.RECIPE,
  },
  {
    name: "slotRecipe()",
    body: "Variants for a component of several elements. One call gives the classes of all of them.",
    more: ["Slot recipes", "/docs/slot-recipes/"],
    code: samples.SLOT_RECIPE,
  },
  {
    name: "createTheme()",
    body: "A contract names the tokens of a design system, and each theme gives them values. A theme that forgets a token is a type error.",
    more: ["Tokens and themes", "/docs/tokens-and-themes/"],
    code: samples.TOKENS,
  },
  {
    name: "assignVars()",
    body: "A value that is known only in the browser goes into a CSS variable. No rule is added to the page.",
    more: ["Runtime values", "/docs/runtime-values/"],
    code: samples.ASSIGN_VARS,
    language: "tsx",
  },
  {
    name: "keyframes()",
    body: "An animation that styles, recipes and themes can share. The build gives it a stable name.",
    more: ["Keyframes", "/docs/keyframes/"],
    code: samples.KEYFRAMES,
  },
];

const TOOLBOX = [
  [
    "No style runtime",
    "Nothing injects styles in the browser, and there is no provider. Components work in React Server Components as they are.",
    "/docs/runtime-values/",
  ],
  [
    "Styles to build on",
    "A library can publish the styles of a recipe. An application adds its own to them with css(), without a copy of the component.",
    "/docs/authoring/#style-handles",
  ],
  [
    "Right-to-left",
    "Mark a style with $rtl and its sides follow the direction of the text. Logical properties work as they are.",
    "/docs/rtl/",
  ],
  [
    "Atomic output",
    "With one build option each declaration becomes a shared class, so CSS stops growing with the number of components.",
    "/docs/atomic-output/",
  ],
  [
    "Stable class names",
    "The same source gives the same names on every machine. A CSS diff shows what an author changed.",
    "/docs/wyw-integration/",
  ],
  [
    "Explain",
    "The build can record where each class comes from: the file, the line and the variant that made it.",
    "/docs/explain/",
  ],
] as const;

export interface LandingProps {
  readonly posts: readonly PostSummary[];
}

export const Landing = ({ posts }: LandingProps): JSX.Element => {
  const top = hero();
  const steps = flow();
  const catalogue = library();
  const tools = toolbox();
  const begin = start();
  return (
    <>
      <Header ruled={false} />
      <main id="main">
        <div className={wrap}>
          <div className={top.root}>
            <div className={top.text}>
              <h1 className={top.title}>CSS in TypeScript, printed at build time</h1>
              <p className={top.lead}>
                dx-styles compiles typed styles, recipes and themes into plain CSS files. The
                browser gets a stylesheet and class names, and no style runtime. It is made for
                design systems and component libraries.
              </p>
              <div className={top.actions}>
                <a className={top.primary} href="/docs/getting-started/">
                  Get started
                </a>
                <a className={textLink} href="#library">
                  What’s in the library
                </a>
              </div>
              <CodeBlock className={top.install} language="sh">
                npm install dx-styles
              </CodeBlock>
            </div>
            <div data-island="separation">
              <Separation />
            </div>
          </div>
        </div>

        <section className={wrap} aria-labelledby="how">
          <h2 className={heading} id="how">
            You write objects, the build writes the stylesheet
          </h2>
          <div className={steps.root}>
            <div className={steps.column}>
              <h3 className={steps.title}>What you write</h3>
              <CodeBlock caption="button.ts">{samples.WRITE}</CodeBlock>
            </div>
            <div className={steps.column}>
              <h3 className={steps.title}>What the build writes</h3>
              <CodeBlock caption="button.css" language="css">
                {samples.BUILD}
              </CodeBlock>
            </div>
            <div className={steps.column}>
              <h3 className={steps.title}>What you render</h3>
              <CodeBlock language="tsx">{samples.RENDER}</CodeBlock>
            </div>
            <div className={steps.column}>
              <h3 className={steps.title}>What the page gets</h3>
              <CodeBlock language="html">{samples.PAGE}</CodeBlock>
            </div>
          </div>
        </section>

        <section className={`${wrap} ${band}`} aria-labelledby="library">
          <h2 className={heading} id="library">
            What’s in the library
          </h2>
          <p className={lead}>
            You write the styles of a design system with these functions. The build turns them into
            CSS, and what is left in the browser only picks class names and sets variables.
          </p>
          <div className={catalogue.root}>
            {LIBRARY.map(({ name, body, more, code, language }) => (
              <article key={name} className={catalogue.item}>
                <div className={catalogue.text}>
                  <h3 className={catalogue.name}>{name}</h3>
                  <p className={catalogue.body}>{body}</p>
                  <a className={cx(textLink, catalogue.more)} href={more[1]}>
                    {more[0]}
                  </a>
                </div>
                <CodeBlock language={language}>{code}</CodeBlock>
              </article>
            ))}
          </div>
          <div className={tools.root}>
            {TOOLBOX.map(([title, body, href]) => (
              <div key={title}>
                <h3 className={tools.title}>
                  <a className={textLink} href={href}>
                    {title}
                  </a>
                </h3>
                <p className={tools.body}>{body}</p>
              </div>
            ))}
          </div>
        </section>

        <section className={cx(wrap, newBand)} aria-labelledby="new">
          <h2 className={heading} id="new">
            New in 2.0: styles that others can change
          </h2>
          <p className={lead}>
            Every application restyles the component library it uses, and usually that means
            guessing at class names and fighting the cascade. In 2.0 a library says what is public,
            in types and in a file that both sides can check.
          </p>
          <div className={features}>
            {FEATURES.map((item) => {
              const classes = feature({ ink: item.ink });
              return (
                <article key={item.title} className={classes.root}>
                  <div className={classes.text}>
                    <h3 className={classes.title}>{item.title}</h3>
                    <p className={classes.body}>{item.body}</p>
                    <a className={classes.more} href={item.more[1]}>
                      {item.more[0]}
                    </a>
                  </div>
                  <div className={classes.code}>
                    {item.code.map(([source, language]) => (
                      <CodeBlock key={source} language={language}>
                        {source}
                      </CodeBlock>
                    ))}
                  </div>
                </article>
              );
            })}
          </div>
        </section>

        <section className={begin.root} aria-labelledby="start">
          <div className={`${wrap} ${band}`}>
            <h2 className={heading} id="start">
              Three steps to the first style
            </h2>
            <ol className={begin.steps}>
              <li className={begin.step}>
                <h3 className={begin.title}>Install the library and a plugin</h3>
                <CodeBlock language="sh" caption="terminal">
                  {samples.INSTALL}
                </CodeBlock>
              </li>
              <li className={begin.step}>
                <h3 className={begin.title}>Add the plugin to the bundler</h3>
                <CodeBlock caption="vite.config.ts">{samples.CONFIG}</CodeBlock>
              </li>
              <li className={begin.step}>
                <h3 className={begin.title}>Write a style next to its component</h3>
                <CodeBlock caption="Card.tsx" language="tsx">
                  {samples.FIRST_STYLE}
                </CodeBlock>
              </li>
            </ol>
            <p className={begin.body}>
              <span className={begin.hosts}>
                Plugins exist for Vite, webpack, Rollup, esbuild, Next.js and more.
              </span>{" "}
              They come from{" "}
              <a className={cx(darkLink, keep)} href={WYW_URL}>
                wyw-in-js
              </a>
              , the engine that Linaria uses too. Not sure dx-styles is the right library?{" "}
              <a className={darkLink} href={COMPARISON_URL}>
                Compare it with five others
              </a>
              .
            </p>
            <div className={begin.actions}>
              <a className={darkLink} href={STARTER_VITE_URL}>
                Open the Vite starter
              </a>
              <a className={darkLink} href={STARTER_NEXT_URL}>
                Open the Next.js starter
              </a>
            </div>
          </div>
        </section>

        {posts.length === 0 ? null : (
          <section className={`${wrap} ${band}`} aria-labelledby="blog">
            <div className={news}>
              <h2 className={heading} id="blog">
                From the blog
              </h2>
              <a className={textLink} href="/blog/">
                All posts
              </a>
            </div>
            <PostCards posts={posts} />
          </section>
        )}
      </main>
      <Footer />
    </>
  );
};
