// The handle of the toolbar's root, as the library publishes it.
export const toolbarRoot = {
  block: "acme-toolbar",
  className: "acme-toolbar",
  is: { vertical: "&[data-vertical]" },
  key: "root",
  kind: "dx-styles/part",
  not: { vertical: "&:not([data-vertical])" },
  selector: ".acme-toolbar",
  version: 1,
  when: { vertical: ".acme-toolbar[data-vertical]" },
} as const;
