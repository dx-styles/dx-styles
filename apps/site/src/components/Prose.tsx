import { prose } from "../styles/prose.styles";
import { DemoFrame } from "../ui-kit/DemoFrame";
import { demos } from "../ui-kit/demos";

/** The text of a guide or a post, with a live example wherever it says `<!--demo name-->`. */
export const Prose = ({ html }: { readonly html: string }): JSX.Element => (
  <>
    {html.split(/<!--demo ([^>]*)-->/).map((part, index) => {
      // The odd parts are the names of the examples.
      if (index % 2 === 0) {
        return <div key={index} className={prose} dangerouslySetInnerHTML={{ __html: part }} />;
      }
      const demo = demos[part];
      if (demo === undefined) {
        throw new Error(`there is no live example "${part}"`);
      }
      return <DemoFrame key={index} name={part} demo={demo} />;
    })}
  </>
);
