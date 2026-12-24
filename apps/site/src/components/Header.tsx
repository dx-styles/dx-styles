import { REPO_URL } from "../links";
import { wrap } from "../styles/layout.styles";
import { header, themeIcon } from "./Header.styles";
import { Mark } from "./Mark";

export interface HeaderProps {
  readonly current?: "blog" | "docs";
  readonly ruled?: boolean;
}

export const Header = ({ current, ruled = true }: HeaderProps): JSX.Element => {
  const classes = header({ ruled });
  return (
    <header className={classes.root}>
      <div className={`${wrap} ${classes.inner}`}>
        <a className={classes.brand} href="/">
          <Mark />
          dx-styles
        </a>
        <nav className={classes.nav} aria-label="Site">
          <a className={classes.link} href="/docs/" aria-current={current === "docs" || undefined}>
            Docs
          </a>
          <a className={classes.link} href="/blog/" aria-current={current === "blog" || undefined}>
            Blog
          </a>
          <a className={classes.link} href={REPO_URL}>
            GitHub
          </a>
          <button
            className={classes.theme}
            type="button"
            data-theme-switch=""
            aria-label="Switch between light and dark"
          >
            <span className={themeIcon} />
          </button>
        </nav>
      </div>
    </header>
  );
};
