import { assignVars, cx } from "dx-styles";
import { type ReactNode, useEffect, useRef, useState } from "react";

import { accent } from "../theme/contract";
import { DEFAULT_INK, type Ink, inks } from "../theme/inks";
import { Select } from "./Select";
import { caption, label, paper, plate, plates, print, stage } from "./Separation.styles";
import { themes } from "./themes";

type Layer = "application" | "components" | "themes" | "tokens";

const ALL: Record<Layer, boolean> = {
  tokens: true,
  themes: true,
  components: true,
  application: true,
};

const sources = (ink: Ink): Partial<Record<Layer, string>> => ({
  tokens: `--site-select-radius: 16px;`,
  themes: `.site-${ink}`,
  components: `.site-select__option[aria-selected="true"] {\n  background-color: var(--site-select-accent);\n}`,
});

/** One component, and the layers of CSS that print it. */
export const Separation = (): JSX.Element => {
  const [on, setOn] = useState(ALL);
  const [ink, setInk] = useState<Ink>(DEFAULT_INK);
  const picked = useRef(false);

  // The page around the picture takes the same ink, as inline custom properties.
  useEffect(() => {
    if (!picked.current) {
      return;
    }
    const root = document.documentElement;
    const vars = Object.entries(assignVars(accent, inks[ink].accent));
    for (const [name, value] of vars) {
      root.style.setProperty(name, String(value));
    }
    return () => {
      for (const [name] of vars) {
        root.style.removeProperty(name);
      }
    };
  }, [ink]);

  const code = sources(ink);
  const renderLabel = (layer: Layer, name: ReactNode): JSX.Element => {
    const classes = label({ layer, on: on[layer] });
    return (
      <div className={classes.root}>
        <label className={classes.switch}>
          <input
            className={classes.box}
            type="checkbox"
            checked={on[layer]}
            onChange={() => {
              setOn({ ...on, [layer]: !on[layer] });
            }}
          />
          {name}
        </label>
        {code[layer] === undefined ? null : <code className={classes.code}>{code[layer]}</code>}
      </div>
    );
  };

  return (
    <div>
      <div className={stage}>
        <div className={plates} aria-hidden="true">
          <div className={plate({ layer: "tokens", on: on.tokens })} />
          <div className={plate({ layer: "themes", on: on.themes })} />
          <div className={plate({ layer: "components", on: on.components })} />
        </div>
        {renderLabel("tokens", "tokens")}
        {renderLabel("themes", "themes")}
        <div className={print}>
          <div
            className={cx(paper, on.themes && themes[ink], on.application && "site-application")}
            data-plate-tokens={on.tokens ? "" : undefined}
          >
            <Select
              id="site-theme"
              value={ink}
              styled={on.components}
              onChange={(next) => {
                picked.current = true;
                setInk(next);
              }}
            />
          </div>
          {renderLabel("application", "your application")}
        </div>
        {renderLabel("components", "components")}
      </div>
      <p className={caption}>
        Three cascade layers of this page and one stylesheet outside them print the control in the
        middle. Switch one off to see what it adds.
      </p>
    </div>
  );
};
