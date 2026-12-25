import { Footer } from "../components/Footer";
import { Header } from "../components/Header";
import { Prose } from "../components/Prose";
import { Title } from "../components/Title";
import { heading, lead, textLink, wrap } from "../styles/layout.styles";
import { docsIndex, docsPage } from "./Docs.styles";
import { Pager } from "./Pager";
import type { DocGroup, View } from "./views";

export const DocsIndex = ({ groups }: { readonly groups: readonly DocGroup[] }): JSX.Element => {
  const classes = docsIndex();
  return (
    <>
      <Header current="docs" />
      <main id="main" className={`${wrap} ${classes.root}`}>
        <h1 className={heading}>Docs</h1>
        <p className={lead}>
          New here? Start with{" "}
          <a className={textLink} href="/docs/getting-started/">
            Getting started
          </a>
          . Component library authors will want the guides under{" "}
          <a className={textLink} href="#style-a-ui-kit">
            Style a UI kit
          </a>{" "}
          and{" "}
          <a className={textLink} href="#build-a-library">
            Build a library
          </a>
          .
        </p>
        <div className={classes.groups}>
          {groups.map((group) => (
            <section key={group.title} className={classes.group}>
              <h2 className={classes.title} id={group.id}>
                {group.title}
              </h2>
              <ul className={classes.list} role="list">
                {group.docs.map((doc) => (
                  <li key={doc.slug}>
                    <a className={classes.link} href={`/docs/${doc.slug}/`}>
                      <span className={classes.name}>{doc.title}</span>
                      <span className={classes.text}>{doc.description}</span>
                    </a>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </main>
      <Footer />
    </>
  );
};

export const DocPage = ({
  doc,
  groups,
  next,
  previous,
}: Extract<View, { kind: "doc" }>): JSX.Element => {
  const classes = docsPage();
  const sections = doc.headings.filter(({ depth }) => depth === 2);
  return (
    <>
      <Header current="docs" />
      <div className={`${wrap} ${classes.root}`}>
        <aside className={classes.side} data-guides="">
          <details className={classes.menu}>
            <summary className={classes.menuTitle}>All guides</summary>
            <nav aria-label="Guides">
              {groups.map((group) => (
                <div key={group.title} className={classes.group}>
                  <h2 className={classes.groupTitle}>{group.title}</h2>
                  <ul className={classes.list} role="list">
                    {group.docs.map(({ slug, title }) => (
                      <li key={slug}>
                        <a
                          className={classes.link}
                          href={`/docs/${slug}/`}
                          aria-current={slug === doc.slug ? "page" : undefined}
                        >
                          {title}
                        </a>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </nav>
          </details>
        </aside>
        <main id="main" className={classes.article}>
          <h1 className={classes.title}>
            <Title>{doc.title}</Title>
          </h1>
          <Prose html={doc.html} />
          <p className={classes.foot}>
            <a href={doc.editUrl}>Edit this page on GitHub</a>
            <a href={`/llms/${doc.slug}.md`}>Read it as Markdown</a>
          </p>
          <Pager folder="/docs/" before={previous} after={next} labels={["Previous", "Next"]} />
        </main>
        {sections.length < 2 ? (
          <span />
        ) : (
          <nav className={classes.toc} aria-labelledby="toc" data-toc="">
            <h2 className={classes.tocTitle} id="toc">
              On this page
            </h2>
            <ul role="list">
              {sections.map(({ id, text }) => (
                <li key={id}>
                  <a className={classes.tocLink} href={`#${id}`}>
                    {text}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        )}
      </div>
      <Footer />
    </>
  );
};
