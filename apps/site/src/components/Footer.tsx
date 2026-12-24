import { BENCHMARKS_URL, COMPARISON_URL, REPO_URL, WYW_URL } from "../links";
import { wrap } from "../styles/layout.styles";
import { footer } from "./Footer.styles";
import { Mark } from "./Mark";

const groups = [
  {
    title: "Learn",
    links: [
      ["Getting started", "/docs/getting-started/"],
      ["All guides", "/docs/"],
      ["Move from styled-components", "/docs/migration-from-styled-components/"],
      ["Move from Linaria", "/docs/migration-from-linaria/"],
    ],
  },
  {
    title: "Follow",
    links: [
      ["Blog", "/blog/"],
      ["RSS", "/rss.xml"],
      ["GitHub", REPO_URL],
      ["npm", "https://www.npmjs.com/package/dx-styles"],
    ],
  },
  {
    title: "Compare",
    links: [
      ["Other libraries", COMPARISON_URL],
      ["Benchmarks", BENCHMARKS_URL],
      ["wyw-in-js", WYW_URL],
      ["Docs for LLMs", "/llms.txt"],
    ],
  },
] as const;

export const Footer = (): JSX.Element => {
  const classes = footer();
  return (
    <footer className={classes.root}>
      <div className={classes.bar} aria-hidden="true">
        {Array.from({ length: 6 }, (_, index) => (
          <span key={index} />
        ))}
      </div>
      <div className={`${wrap} ${classes.inner}`}>
        <div className={classes.about}>
          <div className={classes.brand}>
            <Mark />
            dx-styles
          </div>
          <p>
            Built by Anton Evzhakov, who maintains Linaria and wrote wyw-in-js, the engine that both
            libraries compile with. MIT licensed.
          </p>
        </div>
        {groups.map((group) => (
          <nav key={group.title} className={classes.group} aria-label={group.title}>
            <h2 className={classes.title}>{group.title}</h2>
            <ul className={classes.list} role="list">
              {group.links.map(([label, href]) => (
                <li key={href}>
                  <a className={classes.link} href={href}>
                    {label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </div>
    </footer>
  );
};
