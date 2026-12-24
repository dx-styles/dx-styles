import { createTokenContract, defineParts } from "dx-styles";

export const select = defineParts(
  "acme-select",
  {
    root: { states: ["disabled"] },
    trigger: { className: "AcmeTrigger", states: ["open", "size"] },
    popup: { localStates: { dragging: { selector: ":is(.acme-dragging *)" } } },
  },
  {
    states: {
      disabled: { attribute: "disabled" },
      open: { attribute: "data-state", value: "open" },
      size: ["small", "large"],
    },
  },
);

export const selectVars = createTokenContract(
  { maxHeight: { $default: "300px", $stability: "experimental" } },
  { case: "kebab", declaredOn: [select.popup], prefix: "acme-select" },
);
