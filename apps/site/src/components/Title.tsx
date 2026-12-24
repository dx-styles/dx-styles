import { keep } from "../styles/layout.styles";

const NAMES = /(\b(?:dx-styles|wyw-in-js|css-in-js|styled-components)\b)/i;

/** A title whose names with hyphens stay on one line. */
export const Title = ({ children }: { readonly children: string }): JSX.Element => (
  <>
    {children.split(NAMES).map((part, index) =>
      index % 2 === 1 ? (
        <span key={index} className={keep}>
          {part}
        </span>
      ) : (
        part
      ),
    )}
  </>
);
