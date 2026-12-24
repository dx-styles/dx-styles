import { cx } from "dx-styles";
import { createContext, useContext } from "react";

import { codeBlock, codeSurface } from "./CodeBlock.styles";

/** Gives the inner HTML of `<code>`. The page builder passes shiki here. */
export type Highlight = (source: string, language: string) => string;

export const HighlightContext = createContext<Highlight | undefined>(undefined);

export interface CodeBlockProps {
  readonly children: string;
  readonly caption?: string;
  readonly language?: string;
  readonly className?: string;
}

export const CodeBlock = ({
  children,
  caption,
  language = "ts",
  className,
}: CodeBlockProps): JSX.Element => {
  const highlight = useContext(HighlightContext);
  const classes = codeBlock();
  return (
    <figure className={cx(classes.root, className)}>
      {caption === undefined ? null : (
        <figcaption className={classes.caption}>{caption}</figcaption>
      )}
      <div className={classes.body}>
        <pre className={codeSurface} tabIndex={0}>
          {highlight ? (
            <code dangerouslySetInnerHTML={{ __html: highlight(children, language) }} />
          ) : (
            <code>{children}</code>
          )}
        </pre>
      </div>
    </figure>
  );
};
