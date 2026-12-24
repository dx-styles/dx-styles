import { slotRecipe } from "dx-styles";

import { select, selectVars } from "./parts";

export const selectStyles = slotRecipe({
  parts: select,
  slots: ["chevron", "label"],
  base: {
    root: { display: "flex", flexDirection: "column", gap: "8px" },
    trigger: {
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      gap: selectVars.space,
      width: "100%",
      minHeight: "56px",
      paddingInline: "18px",
      border: `1px solid ${selectVars.line}`,
      borderRadius: selectVars.radius,
      backgroundColor: selectVars.surface,
      fontSize: "19px",
      fontWeight: 600,
      textAlign: "start",
    },
    popup: {
      display: "grid",
      gap: "2px",
      padding: "6px",
      border: `1px solid ${selectVars.line}`,
      borderRadius: selectVars.radius,
      backgroundColor: selectVars.surface,
      [select.popup.not.open]: { display: "none" },
    },
    option: {
      display: "flex",
      alignItems: "center",
      gap: selectVars.space,
      minHeight: "46px",
      paddingInline: selectVars.space,
      borderRadius: `calc(${selectVars.radius} - 6px)`,
      fontSize: "18px",
      cursor: "pointer",
      "&:hover": { boxShadow: `inset 0 0 0 2px ${selectVars.accent}` },
      [select.option.is.selected]: {
        backgroundColor: selectVars.accent,
        color: selectVars.onAccent,
        fontWeight: 600,
      },
    },
    swatch: { flex: "none", width: "28px", height: "28px" },
    chevron: {
      width: "11px",
      height: "11px",
      borderInlineEnd: "3px solid currentColor",
      borderBlockEnd: "3px solid currentColor",
      transform: "translateY(-3px) rotate(45deg)",
    },
  },
});
