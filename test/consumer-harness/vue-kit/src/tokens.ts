import { createTokenContract, css } from "dx-styles";

export const toolbarVars = createTokenContract(
  { gap: { $default: "4px" }, ring: { color: null } },
  { category: "Toolbar", prefix: "northwind-toolbar" },
);

export const root = css({ display: "flex", gap: toolbarVars.gap });
