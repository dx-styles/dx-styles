import { choiceOf, type Demo, pageHtml } from "./demo";
import { demoFrame } from "./DemoFrame.styles";
import { sheetsHtml } from "./sheets";

export interface DemoFrameProps {
  readonly name: string;
  readonly demo: Demo;
}

/**
 * An example as it is before the first choice. It takes its place on the page, but nobody sees it
 * until run.ts brings it to life: without the script its controls would do nothing.
 */
export const DemoFrame = ({ name, demo }: DemoFrameProps): JSX.Element => {
  const choice = choiceOf(demo.controls);
  const page = pageHtml(demo, choice);
  const classes = demoFrame({ intro: demo.intro !== undefined, picture: page !== undefined });
  return (
    <div className={classes.root} data-demo={name}>
      {demo.intro === undefined ? null : <p className={classes.intro}>{demo.intro}</p>}
      <div className={classes.frame}>
        <fieldset className={classes.controls}>
          <legend className={classes.legend}>{demo.legend}</legend>
          {demo.controls.map((control) => (
            <label key={`${control.name} ${control.value}`} className={classes.label}>
              <input
                className={classes.input}
                type={control.value === undefined ? "checkbox" : "radio"}
                name={control.name}
                value={control.value}
                defaultChecked={control.checked}
              />
              {control.code ? (
                <code className={classes.labelCode}>{control.label}</code>
              ) : (
                control.label
              )}
            </label>
          ))}
        </fieldset>
        {page === undefined ? null : (
          <div data-page="">
            <template {...{ shadowrootmode: "open" }} dangerouslySetInnerHTML={{ __html: page }} />
          </div>
        )}
        <output className={classes.output} />
        <div
          className={classes.sheets}
          data-sheets=""
          dangerouslySetInnerHTML={{ __html: sheetsHtml(demo.sheets(choice)) }}
        />
      </div>
    </div>
  );
};
