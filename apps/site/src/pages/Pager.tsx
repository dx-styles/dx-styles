import { Title } from "../components/Title";
import { pager } from "./Docs.styles";
import type { PageLink } from "./views";

export interface PagerProps {
  readonly folder: "/blog/" | "/docs/";
  readonly before?: PageLink;
  readonly after?: PageLink;
  readonly labels: readonly [before: string, after: string];
}

export const Pager = ({ folder, before, after, labels }: PagerProps): JSX.Element => {
  const classes = pager();
  const render = (page: PageLink | undefined, label: string): JSX.Element =>
    page === undefined ? (
      <span />
    ) : (
      <a className={classes.link} href={`${folder}${page.slug}/`}>
        <span className={classes.hint}>{label}</span>
        <Title>{page.title}</Title>
      </a>
    );
  return (
    <nav className={classes.root} aria-label="Neighbouring pages">
      {render(before, labels[0])}
      {render(after, labels[1])}
    </nav>
  );
};
