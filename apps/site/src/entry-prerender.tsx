import { StrictMode } from "react";
import { renderToString } from "react-dom/server";

import { type Highlight, HighlightContext } from "./components/CodeBlock";
import { Landing } from "./landing/Landing";
import { BlogIndex, PostPage } from "./pages/Blog";
import { DocPage, DocsIndex } from "./pages/Docs";
import type { View } from "./pages/views";
import { skipLink } from "./styles/layout.styles";

const renderView = (view: View): JSX.Element => {
  switch (view.kind) {
    case "landing":
      return <Landing posts={view.posts} />;
    case "docs-index":
      return <DocsIndex groups={view.groups} />;
    case "doc":
      return <DocPage {...view} />;
    case "blog-index":
      return <BlogIndex posts={view.posts} />;
    case "post":
      return <PostPage {...view} />;
  }
};

/** The body of a page. Its text needs no JavaScript in the browser. */
export const render = (view: View, highlight: Highlight): string =>
  renderToString(
    <StrictMode>
      <HighlightContext value={highlight}>
        <a className={skipLink} href="#main">
          Skip to the text
        </a>
        {renderView(view)}
      </HighlightContext>
    </StrictMode>,
  );
