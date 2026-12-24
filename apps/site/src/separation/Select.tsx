import { type KeyboardEvent, useState } from "react";

import { ink as inkClass, press } from "../components/Mark.styles";
import { type Ink, inkNames, inks } from "../theme/inks";
import { select } from "./parts";
import { selectStyles } from "./Select.styles";

const bare = {
  root: select.root.className,
  trigger: select.trigger.className,
  popup: select.popup.className,
  option: select.option.className,
  swatch: select.swatch.className,
  chevron: undefined,
  label: undefined,
};

const Swatch = ({ ink, className }: { readonly ink: Ink; readonly className: string }) => {
  const [first, second = first] = inks[ink].plates;
  return (
    <svg
      className={`${press} ${className}`}
      width="28"
      height="28"
      viewBox="0 0 28 28"
      aria-hidden="true"
    >
      <rect width="28" height="28" fill="#ffffff" />
      <rect className={inkClass[first]} x="3" y="3" width="17" height="17" />
      <rect className={inkClass[second]} x="8" y="8" width="17" height="17" />
    </svg>
  );
};

export interface SelectProps {
  readonly id: string;
  readonly value: Ink;
  readonly onChange: (next: Ink) => void;
  /** Without styles an element has the public class of its part and nothing else. */
  readonly styled: boolean;
}

export const Select = ({ id, value, onChange, styled }: SelectProps): JSX.Element => {
  const [open, setOpen] = useState(true);
  const classes = styled ? selectStyles() : bare;
  const state = open ? "open" : "closed";
  const optionId = (name: Ink): string => `${id}-${name}`;

  const onKeyDown = (event: KeyboardEvent): void => {
    const index = inkNames.indexOf(value);
    const moves: Record<string, number> = {
      ArrowDown: Math.min(index + 1, inkNames.length - 1),
      ArrowUp: Math.max(index - 1, 0),
      Home: 0,
      End: inkNames.length - 1,
    };
    if (event.key in moves) {
      event.preventDefault();
      setOpen(true);
      onChange(inkNames[moves[event.key]]);
    } else if (event.key === "Escape") {
      setOpen(false);
    }
  };

  return (
    <div className={classes.root}>
      <button
        className={classes.trigger}
        type="button"
        role="combobox"
        aria-label="Theme of this page"
        aria-expanded={open}
        aria-controls={`${id}-popup`}
        aria-activedescendant={open ? optionId(value) : undefined}
        data-state={state}
        onClick={() => {
          setOpen(!open);
        }}
        onKeyDown={onKeyDown}
      >
        <span className={classes.label}>{inks[value].label}</span>
        <span className={classes.chevron} aria-hidden="true" />
      </button>
      <div
        className={classes.popup}
        id={`${id}-popup`}
        role="listbox"
        aria-label="Theme of this page"
        data-state={state}
        hidden={!open}
      >
        {inkNames.map((name) => (
          <div
            key={name}
            className={classes.option}
            id={optionId(name)}
            role="option"
            aria-selected={name === value}
            onClick={() => {
              onChange(name);
            }}
          >
            <Swatch ink={name} className={classes.swatch} />
            {inks[name].label}
          </div>
        ))}
      </div>
    </div>
  );
};
